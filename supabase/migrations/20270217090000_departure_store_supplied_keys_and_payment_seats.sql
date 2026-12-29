-- Two database functions that fail on every real call, found when the code was audited in December 2026. Neither signature changes.
--
-- 1. apply_departure_store_changes_atomic (20261122090001), used by booking creation, listed every column of each table in its INSERT.
--    jsonb_populate_recordset gives NULL for a key the app did not send, and an explicit NULL beats the column default, so a booking failed on
--    row_version / attribution_type, and a traveller row on journey_status / relationship_to_primary. An UPDATE through it would have blanked
--    every unsent column that allows NULL. _v2 (20270116090000) lists the union of keys in the payload, which still blanks a column when only
--    some of the rows carry it.
--    Now one function body does the work (_v2) and the first version calls it without a version guard. For each row and column:
--      - the row sent the key: the sent value, including an explicit null;
--      - it did not, and the row exists: the stored value, unchanged;
--      - it did not, and the row is new: the column default (agency_id: the agency this call is for, so the service role works too).
--    It stays one statement per table, so foreign keys between rows of one payload and the capacity trigger behave as before.
--    Both versions also never deleted anything: `for i in reverse 1..19` counts down from 1 and so runs zero times. The bounds are now the right
--    way round, so a removed row is removed, children before parents.
-- 2. record_departure_booking_payment_atomic (20261121090000) assigned departure_groups.available_seats, a generated column, so Postgres refused
--    the first payment on every HELD booking. The assignment is removed; the column follows capacity, booked_seats and held_seats on its own.
--    Nothing else in that function changes.
-- 3. Once (1) let a booking reach the last step, it failed for Marketing and Operations, who may add bookings in the app: the atomic function
--    seeds the finance payment schedule as the caller, and only Finance and Administrators may write booking_payment_milestones. The policies stay
--    as they are. seed_new_booking_finance is a definer wrapper around the unchanged seeding function: the schedule comes from the group's
--    published pricing, not from the caller. An opening payment is still recorded only for Finance, Administrators and the service role.
--    The same booking also writes one empty document row per requirement, which Marketing could not insert. A new insert-only policy allows
--    exactly that empty row; Marketing still cannot change or remove a document.
--
-- Reverse: re-apply the bodies from the files named above (that restores the failures).

drop policy if exists "sales create empty pilgrim documents" on public.departure_group_pilgrim_documents;
create policy "sales create empty pilgrim documents" on public.departure_group_pilgrim_documents
  for insert to authenticated
  with check (
    agency_id = (select public.current_agency_id())
    and public.staff_role_in('MARKETING')
    and status = 'NOT_SUBMITTED'
    and file_path is null and submitted_at is null and verified_at is null
  );

create or replace function public.seed_new_booking_finance(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_agency uuid;
  v_paid numeric;
begin
  select agency_id, amount_paid into strict v_agency, v_paid from public.departure_group_bookings where id = p_booking_id;
  if coalesce(auth.role(), '') <> 'service_role' and (
       v_agency is distinct from public.current_agency_id()
       or not public.staff_role_in('ADMIN', 'FINANCE', 'MARKETING', 'OPERATIONS')
       or (coalesce(v_paid, 0) > 0 and not public.staff_role_in('ADMIN', 'FINANCE'))
     ) then
    raise exception 'Not allowed to create the payment schedule for this booking' using errcode = '42501';
  end if;
  perform public.seed_departure_booking_finance_atomic(p_booking_id);
end;
$$;

revoke all on function public.seed_new_booking_finance(uuid) from public, anon;
grant execute on function public.seed_new_booking_finance(uuid) to authenticated, service_role;

create or replace function public.apply_departure_store_changes_atomic_v2(
  p_changes jsonb,
  p_deletes jsonb,
  p_agency_id uuid,
  p_new_booking_ids uuid[] default '{}'::uuid[],
  p_expected_versions jsonb default '{}'::jsonb
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_order text[] := array[
    'departure_groups', 'departure_group_package_snapshots',
    'departure_group_pricing', 'departure_group_cost_estimates',
    'departure_group_flights', 'departure_group_flight_legs',
    'departure_group_accommodations', 'departure_group_rooms',
    'departure_group_transports', 'departure_group_bookings',
    'departure_group_pilgrims', 'departure_group_pilgrim_documents',
    'departure_group_pilgrim_charges', 'departure_group_pilgrim_deviations',
    'booking_traveller_relationships', 'departure_group_room_assignments',
    'departure_group_readiness_items', 'departure_group_tasks',
    'departure_group_activity_logs'
  ];
  v_table text;
  v_index integer;
  v_booking_id uuid;
  v_payload jsonb;
  v_sent text[];
  v_columns text;
  v_values text;
  v_updates text;
  v_pk text;
  v_key text;
  v_expected text;
begin
  if p_agency_id is null
     or (coalesce(auth.role(), '') <> 'service_role'
         and p_agency_id is distinct from public.current_agency_id()) then
    raise exception 'Atomic departure mutation has no valid current agency' using errcode = '42501';
  end if;

  -- Optimistic-concurrency guard: lock each booking this call updates and check it is still the version the caller read.
  for v_key, v_expected in
    select key, value from jsonb_each_text(coalesce(p_expected_versions, '{}'::jsonb))
  loop
    perform 1
      from public.departure_group_bookings b
     where b.id = v_key::uuid
       and b.row_version = v_expected::integer
       for update;
    if not found then
      raise exception 'departure_group_bookings.%: row_version % no longer matches - modified by another write since it was loaded.',
        v_key, v_expected using errcode = '40001';
    end if;
  end loop;

  foreach v_table in array v_order loop
    v_payload := coalesce(p_changes -> v_table, '[]'::jsonb);
    if jsonb_array_length(v_payload) = 0 then continue; end if;
    if exists (
      select 1 from jsonb_array_elements(v_payload) x
      where x ? 'agency_id' and x->>'agency_id' is not null
        and x->>'agency_id' <> p_agency_id::text
    ) then
      raise exception 'Atomic departure mutation contains a row from another agency' using errcode = '42501';
    end if;

    select a.attname into v_pk
    from pg_index i join pg_attribute a
      on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
    where i.indrelid = format('public.%I', v_table)::regclass and i.indisprimary
    order by a.attnum limit 1;

    select array_agg(distinct k) into v_sent
    from jsonb_array_elements(v_payload) x, jsonb_object_keys(x) k;

    -- Hold the rows being updated, so a stored value carried over below cannot be a stale one.
    execute format(
      'select 1 from public.%1$I t where t.%2$I::text in (select x->>%2$L from jsonb_array_elements($1) x) order by t.%2$I for update',
      v_table, v_pk
    ) using v_payload;

    -- Every writable column is listed, but only a column some row sent is updated. `cur` is the stored row, if there is one.
    select
      string_agg(format('%I', a.attname), ', ' order by a.attnum),
      string_agg(
        format(
          'case when j.item ? %1$L then r.%2$I when cur.%3$I is not null then cur.%2$I else %4$s end',
          a.attname, a.attname, v_pk,
          case when a.attname = 'agency_id' then '$2' else coalesce(pg_get_expr(d.adbin, d.adrelid), 'null') end
        ),
        ', ' order by a.attnum
      ),
      string_agg(format('%1$I = excluded.%1$I', a.attname), ', ' order by a.attnum)
        filter (where a.attname::text = any(v_sent) and a.attname <> v_pk)
      into v_columns, v_values, v_updates
    from pg_attribute a
    left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    where a.attrelid = format('public.%I', v_table)::regclass
      and a.attnum > 0 and not a.attisdropped
      and a.attgenerated = '' and a.attidentity = '';

    execute format(
      'insert into public.%1$I (%2$s) '
      'select %3$s '
      'from jsonb_array_elements($1) with ordinality as j(item, position) '
      'cross join lateral jsonb_populate_record(null::public.%1$I, j.item) r '
      'left join public.%1$I cur on cur.%4$I = r.%4$I '
      'order by j.position '
      'on conflict (%4$I) do %5$s',
      v_table, v_columns, v_values, v_pk,
      case when v_updates is null then 'nothing' else 'update set ' || v_updates end
    ) using v_payload, p_agency_id;
  end loop;

  -- Activity is append-only; all other rows are deleted child-first (a REVERSE loop starts at its first bound).
  for v_index in reverse array_upper(v_order, 1)..array_lower(v_order, 1) loop
    v_table := v_order[v_index];
    if v_table = 'departure_group_activity_logs' then continue; end if;
    v_payload := coalesce(p_deletes -> v_table, '[]'::jsonb);
    if jsonb_array_length(v_payload) = 0 then continue; end if;
    select a.attname into v_pk
    from pg_index i join pg_attribute a
      on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
    where i.indrelid = format('public.%I', v_table)::regclass and i.indisprimary
    order by a.attnum limit 1;
    execute format(
      'delete from public.%I where %I::text in (select value from jsonb_array_elements_text($1))',
      v_table, v_pk
    ) using v_payload;
  end loop;

  foreach v_booking_id in array p_new_booking_ids loop
    perform public.seed_new_booking_finance(v_booking_id);
  end loop;
end;
$$;

revoke all on function public.apply_departure_store_changes_atomic_v2(jsonb, jsonb, uuid, uuid[], jsonb) from public, anon;
grant execute on function public.apply_departure_store_changes_atomic_v2(jsonb, jsonb, uuid, uuid[], jsonb) to authenticated, service_role;

create or replace function public.apply_departure_store_changes_atomic(
  p_changes jsonb,
  p_deletes jsonb,
  p_agency_id uuid,
  p_new_booking_ids uuid[] default '{}'::uuid[]
)
returns void
language sql
security invoker
set search_path = public
as $$
  select public.apply_departure_store_changes_atomic_v2(p_changes, p_deletes, p_agency_id, p_new_booking_ids, '{}'::jsonb);
$$;

revoke all on function public.apply_departure_store_changes_atomic(jsonb, jsonb, uuid, uuid[]) from public, anon;
grant execute on function public.apply_departure_store_changes_atomic(jsonb, jsonb, uuid, uuid[]) to authenticated, service_role;

create or replace function public.record_departure_booking_payment_atomic(
  p_booking_id uuid,
  p_departure_group_id uuid,
  p_amount numeric,
  p_currency text,
  p_method text,
  p_payment_reference text,
  p_reference_number text,
  p_proof_path text,
  p_paid_at timestamptz,
  p_internal_note text,
  p_pending_allocations jsonb,
  p_actor_id uuid,
  p_actor_name text
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  b record;
  pmt_id uuid;
  m record;
  requested numeric := 0;
  remaining numeric;
  applied numeric;
  old_status text;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero' using errcode = '22023';
  end if;

  -- Lock parent rows in a stable order.  This serializes capacity and money
  -- changes for one booking/group without blocking unrelated departures.
  perform pg_advisory_xact_lock(hashtextextended(p_departure_group_id::text, 0));
  select id, capacity into strict m from public.departure_groups
    where id = p_departure_group_id for update;
  select * into strict b from public.departure_group_bookings
    where id = p_booking_id for update;

  if b.departure_group_id is distinct from p_departure_group_id then
    raise exception 'Booking does not belong to the selected departure group' using errcode = '23514';
  end if;
  if b.agency_id is distinct from public.current_agency_id() then
    raise exception 'Booking is outside the current agency' using errcode = '42501';
  end if;
  if b.booking_status = 'CANCELLED' then
    raise exception 'Cancelled bookings cannot receive payments' using errcode = '23514';
  end if;
  if coalesce(b.currency, 'LKR') <> coalesce(p_currency, 'LKR') then
    raise exception 'Payment currency does not match the booking contract' using errcode = '23514';
  end if;
  if p_amount > b.outstanding_balance then
    raise exception 'Payment exceeds the outstanding booking balance' using errcode = '23514';
  end if;

  insert into public.payments (
    payment_reference, booking_id, departure_group_id, agency_id, amount,
    currency, paid_at, method, reference_number, proof_path, status,
    internal_note, recorded_by, recorded_by_name
  ) values (
    p_payment_reference, b.id, b.departure_group_id, b.agency_id, p_amount,
    coalesce(p_currency, 'LKR'), coalesce(p_paid_at, now()), p_method,
    nullif(trim(p_reference_number), ''), p_proof_path, 'COMPLETED',
    nullif(trim(p_internal_note), ''), p_actor_id, coalesce(p_actor_name, 'Staff')
  ) returning id into pmt_id;

  -- A selected allocation is validated against locked milestone rows.  An
  -- empty selection is allocated oldest-due-first, preserving unapplied
  -- balance only when the booking has no open milestones.
  if jsonb_array_length(coalesce(p_pending_allocations, '[]'::jsonb)) > 0 then
    select coalesce(sum((x.amount)::numeric), 0) into requested
    from jsonb_to_recordset(p_pending_allocations) as x(milestone_id uuid, amount numeric);
    if requested > p_amount then
      raise exception 'Milestone allocations exceed the payment amount' using errcode = '23514';
    end if;
    if (select count(*) from jsonb_to_recordset(p_pending_allocations) as x(milestone_id uuid, amount numeric))
       <> (select count(distinct x.milestone_id) from jsonb_to_recordset(p_pending_allocations) as x(milestone_id uuid, amount numeric)) then
      raise exception 'Duplicate milestone allocation' using errcode = '23514';
    end if;
    for m in select x.milestone_id, x.amount from jsonb_to_recordset(p_pending_allocations) as x(milestone_id uuid, amount numeric) loop
      if m.amount <= 0 then raise exception 'Allocation must be positive' using errcode = '22023'; end if;
      perform 1 from public.booking_payment_milestones
        where id = m.milestone_id and booking_id = b.id and not waived
          and m.amount <= (amount - paid_amount) for update;
      if not found then
        raise exception 'Milestone allocation is invalid or exceeds its remaining balance' using errcode = '23514';
      end if;
      insert into public.payment_allocations(payment_id, milestone_id, amount)
        values (pmt_id, m.milestone_id, m.amount);
    end loop;
  else
    remaining := p_amount;
    for m in select id, amount, paid_amount from public.booking_payment_milestones
      where booking_id = b.id and not waived and paid_amount < amount
      order by due_at asc nulls last, sequence asc for update loop
      exit when remaining <= 0;
      applied := least(remaining, greatest(m.amount - m.paid_amount, 0));
      if applied > 0 then
        insert into public.payment_allocations(payment_id, milestone_id, amount)
          values (pmt_id, m.id, applied);
        remaining := remaining - applied;
      end if;
    end loop;
  end if;

  old_status := b.booking_status;
  update public.departure_group_bookings
  set amount_paid = amount_paid + p_amount,
      outstanding_balance = greatest(total_booking_value - (amount_paid + p_amount), 0),
      next_due_at = case when greatest(total_booking_value - (amount_paid + p_amount), 0) <= 0 then null else next_due_at end,
      booking_status = case when booking_status in ('HELD', 'DEPOSIT_PENDING') then 'CONFIRMED' else booking_status end,
      confirmed_at = case when booking_status in ('HELD', 'DEPOSIT_PENDING') then coalesce(confirmed_at, now()) else confirmed_at end,
      booked_at = case when booking_status in ('HELD', 'DEPOSIT_PENDING') then coalesce(booked_at, now()) else booked_at end,
      seat_hold_expires_at = case when booking_status = 'HELD' then null else seat_hold_expires_at end
  where id = b.id;

  if old_status = 'HELD' then
    update public.departure_groups
    set held_seats = greatest(held_seats - b.traveller_count, 0),
        booked_seats = booked_seats + b.traveller_count,
        updated_at = now()
    where id = b.departure_group_id;
  end if;

  update public.departure_group_pilgrims
  set payment_status = case
        when (b.total_booking_value) <= 0 or (b.amount_paid + p_amount) >= b.total_booking_value then 'PAID_IN_FULL'
        when (b.amount_paid + p_amount) > 0 then 'PARTIAL'
        else 'NOT_STARTED' end,
      seat_status = case when seat_status = 'HELD' then 'CONFIRMED' else seat_status end
  where booking_id = b.id and payment_status <> 'REFUND_PENDING';

  return jsonb_build_object(
    'payment_id', pmt_id,
    'outstanding_balance', greatest(b.total_booking_value - (b.amount_paid + p_amount), 0)
  );
end;
$$;

revoke all on function public.record_departure_booking_payment_atomic(uuid, uuid, numeric, text, text, text, text, text, timestamptz, text, jsonb, uuid, text) from public, anon;
grant execute on function public.record_departure_booking_payment_atomic(uuid, uuid, numeric, text, text, text, text, text, timestamptz, text, jsonb, uuid, text) to authenticated, service_role;
