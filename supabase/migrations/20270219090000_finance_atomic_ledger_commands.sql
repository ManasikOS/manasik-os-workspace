-- Finance ledger commands that commit or roll back as one unit.
--
-- Why:
--   * Paying a refund lowered the booking balance first and then inserted a negative payment with no `reverses_payment_id`. The check
--     `payments_reversal_shape` rejected that row, so nothing was recorded, and every retry lowered the balance again.
--   * Verifying and reversing a payment were several separate writes with no lock. Two clicks, or one failure part way, could apply the same money twice.
--   * Two refund requests made at the same moment could together ask for more than the booking had paid.
--   * Two payments with the same bank reference could be saved for one booking when they were submitted together.
--
-- Every function runs as the caller, so the existing row policies (ADMIN and FINANCE, own agency) still decide who may write. Each one takes the same
-- advisory lock per departure group as `record_departure_booking_payment_atomic`, then locks its rows, then checks the status again.
-- A refused command returns {"ok": false, "error": "..."} and writes nothing.

-- 1. A refund payout is a negative row that does not reverse one particular payment.
alter table public.payments drop constraint if exists payments_reversal_shape;
alter table public.payments add constraint payments_reversal_shape check (
  (reverses_payment_id is null and amount > 0)
  or (reverses_payment_id is not null and amount < 0 and reversal_reason is not null)
  or (reverses_payment_id is null and amount < 0 and status = 'REFUNDED')
);

-- 2. One live payment per booking and reference number.
create or replace function public.reject_duplicate_payment_reference()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.amount > 0 and new.status in ('COMPLETED', 'PENDING_VERIFICATION') and nullif(btrim(new.reference_number), '') is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('payment-reference:' || new.booking_id::text, 0));
    if exists (
      select 1 from public.payments p
       where p.booking_id = new.booking_id
         and p.amount > 0
         and p.status in ('COMPLETED', 'PENDING_VERIFICATION')
         and btrim(p.reference_number) = btrim(new.reference_number)
    ) then
      raise exception 'PAYMENT_REFERENCE_DUPLICATE' using errcode = '23505';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.reject_duplicate_payment_reference() from public, anon, authenticated;

drop trigger if exists payments_reject_duplicate_reference on public.payments;
create trigger payments_reject_duplicate_reference
  before insert on public.payments
  for each row execute function public.reject_duplicate_payment_reference();

-- 3. Re-derives what follows from a booking's paid amount: the next due date and each traveller's payment status. Safe to run again at any time.
create or replace function public.refresh_booking_payment_projection(p_booking_id uuid, p_resolves_refund boolean default false)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  b public.departure_group_bookings%rowtype;
  v_next_due timestamptz;
  v_status text;
begin
  select * into b from public.departure_group_bookings where id = p_booking_id for update;
  if not found then return; end if;

  if b.booking_status = 'CANCELLED' then
    v_next_due := b.next_due_at;
  elsif b.outstanding_balance <= 0 then
    v_next_due := null;
  elsif exists (select 1 from public.booking_payment_milestones m where m.booking_id = b.id and not m.waived) then
    -- The first instalment that the money received so far does not cover.
    select x.due_at into v_next_due
      from (
        select m.due_at, m.sequence, sum(m.amount) over (order by m.sequence, m.id) as running_total
          from public.booking_payment_milestones m
         where m.booking_id = b.id and not m.waived
      ) x
     where x.running_total > b.amount_paid
     order by x.sequence
     limit 1;
  else
    v_next_due := b.next_due_at;
  end if;

  if v_next_due is distinct from b.next_due_at then
    update public.departure_group_bookings set next_due_at = v_next_due where id = b.id;
  end if;

  v_status := case
    when b.total_booking_value <= 0 or b.amount_paid >= b.total_booking_value then 'PAID_IN_FULL'
    when v_next_due is not null and v_next_due < pg_catalog.now() then 'OVERDUE'
    when b.amount_paid <= 0 then 'NOT_STARTED'
    else 'PARTIAL'
  end;
  update public.departure_group_pilgrims
     set payment_status = v_status
   where booking_id = b.id
     and (payment_status <> 'REFUND_PENDING' or p_resolves_refund)
     and payment_status is distinct from v_status;
end;
$$;

-- 4. Moves money on the per-traveller schedule shown on the Pilgrims page: forward it fills the earliest instalments, backward it empties the latest.
create or replace function public.shift_pilgrim_payment_milestones(p_booking_id uuid, p_amount numeric, p_actor_name text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  m record;
  v_left numeric := pg_catalog.abs(p_amount);
  v_applied numeric;
begin
  if p_amount > 0 then
    for m in
      select id, amount, paid_amount from public.pilgrim_payment_milestones
       where booking_id = p_booking_id and paid_amount < amount order by sequence, pilgrim_id for update
    loop
      exit when v_left <= 0;
      v_applied := least(v_left, m.amount - m.paid_amount);
      update public.pilgrim_payment_milestones
         set paid_amount = paid_amount + v_applied,
             paid_at = case when paid_amount + v_applied >= amount then pg_catalog.now() else paid_at end,
             recorded_by_name = p_actor_name
       where id = m.id;
      v_left := v_left - v_applied;
    end loop;
  else
    for m in
      select id, paid_amount from public.pilgrim_payment_milestones
       where booking_id = p_booking_id and paid_amount > 0 order by sequence desc, pilgrim_id for update
    loop
      exit when v_left <= 0;
      v_applied := least(v_left, m.paid_amount);
      update public.pilgrim_payment_milestones
         set paid_amount = paid_amount - v_applied,
             paid_at = case when paid_amount - v_applied < amount then null else paid_at end,
             recorded_by_name = p_actor_name
       where id = m.id;
      v_left := v_left - v_applied;
    end loop;
  end if;
end;
$$;

-- 5. Verify a pending payment.
create or replace function public.verify_booking_payment_atomic(p_payment_id uuid, p_receipt_prefix text, p_actor_id uuid, p_actor_name text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_group uuid;
  p public.payments%rowtype;
  b public.departure_group_bookings%rowtype;
  m record;
  v_left numeric;
  v_applied numeric;
  v_held boolean;
  v_receipt text;
  v_actor text := coalesce(nullif(btrim(p_actor_name), ''), 'Staff');
begin
  select departure_group_id into v_group from public.payments where id = p_payment_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'That payment no longer exists.'); end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_group::text, 0));
  perform 1 from public.departure_groups where id = v_group for update;

  select * into p from public.payments where id = p_payment_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'Your role cannot verify payments.'); end if;
  if p.status <> 'PENDING_VERIFICATION' then
    return jsonb_build_object('ok', false, 'error', 'Only a payment pending verification can be marked verified.');
  end if;
  select * into b from public.departure_group_bookings where id = p.booking_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'That booking no longer exists.'); end if;
  if b.booking_status = 'CANCELLED' then return jsonb_build_object('ok', false, 'error', 'This booking has been cancelled.'); end if;
  if b.outstanding_balance <= 0 then return jsonb_build_object('ok', false, 'error', 'This booking is already paid in full.'); end if;
  if p.amount > b.outstanding_balance then
    return jsonb_build_object('ok', false, 'error',
      'Payment exceeds the outstanding balance of ' || to_char(b.outstanding_balance, 'FM999,999,999,990.00') || '.');
  end if;

  v_receipt := public.next_finance_reference_number('payments:receipt_number', p_receipt_prefix,
    extract(year from (now() at time zone 'Asia/Colombo'))::integer);
  update public.payments
     set status = 'COMPLETED', verified_at = now(), verified_by = p_actor_id, verified_by_name = v_actor,
         receipt_number = v_receipt, receipt_issued_at = now(), pending_allocations = null
   where id = p.id and status = 'PENDING_VERIFICATION';
  if not found then raise exception 'The payment was changed by someone else' using errcode = '40001'; end if;

  -- The instalments chosen when the payment was recorded, never more than each still owes or than the payment holds.
  v_left := p.amount;
  for m in
    select ms.id, least(c.amount, ms.amount - ms.paid_amount) as amount
      from jsonb_to_recordset(coalesce(p.pending_allocations, '[]'::jsonb)) as c(milestone_id uuid, amount numeric)
      join public.booking_payment_milestones ms on ms.id = c.milestone_id
     where ms.booking_id = b.id and not ms.waived and ms.paid_amount < ms.amount and c.amount > 0
     order by ms.sequence
       for update of ms
  loop
    exit when v_left <= 0;
    v_applied := least(m.amount, v_left);
    insert into public.payment_allocations (payment_id, milestone_id, amount) values (p.id, m.id, v_applied);
    v_left := v_left - v_applied;
  end loop;
  -- No usable choice: settle the oldest instalments first.
  if v_left = p.amount then
    for m in
      select id, amount - paid_amount as amount from public.booking_payment_milestones
       where booking_id = b.id and not waived and paid_amount < amount
       order by due_at asc nulls last, sequence asc for update
    loop
      exit when v_left <= 0;
      v_applied := least(m.amount, v_left);
      insert into public.payment_allocations (payment_id, milestone_id, amount) values (p.id, m.id, v_applied);
      v_left := v_left - v_applied;
    end loop;
  end if;

  v_held := b.booking_status = 'HELD';
  update public.departure_group_bookings
     set amount_paid = b.amount_paid + p.amount,
         outstanding_balance = greatest(b.total_booking_value - (b.amount_paid + p.amount), 0),
         booking_status = case when booking_status in ('HELD', 'DEPOSIT_PENDING') then 'CONFIRMED' else booking_status end,
         confirmed_at = case when booking_status in ('HELD', 'DEPOSIT_PENDING') then coalesce(confirmed_at, now()) else confirmed_at end,
         booked_at = case when booking_status in ('HELD', 'DEPOSIT_PENDING') then coalesce(booked_at, now()) else booked_at end,
         seat_hold_expires_at = case when booking_status = 'HELD' then null else seat_hold_expires_at end
   where id = b.id;
  if not found then raise exception 'The booking could not be updated' using errcode = '42501'; end if;

  if v_held then
    update public.departure_groups
       set held_seats = greatest(held_seats - b.traveller_count, 0),
           booked_seats = booked_seats + b.traveller_count,
           updated_at = now()
     where id = b.departure_group_id;
  end if;
  update public.departure_group_pilgrims set seat_status = 'CONFIRMED' where booking_id = b.id and seat_status = 'HELD';

  perform public.refresh_booking_payment_projection(b.id);
  perform public.shift_pilgrim_payment_milestones(b.id, p.amount, v_actor);

  insert into public.departure_group_activity_logs (departure_group_id, agency_id, actor_id, actor_name_snapshot, action_type, entity_type, entity_id,
    before_value, after_value, message, is_high_impact)
  values (b.departure_group_id, b.agency_id, p_actor_id, v_actor, 'PAYMENT_RECORDED', 'PAYMENT', b.id,
    jsonb_build_object('amount_paid', b.amount_paid), jsonb_build_object('amount_paid', b.amount_paid + p.amount),
    'Recorded ' || p.currency || ' ' || to_char(p.amount, 'FM999,999,999,990.00') || ' for ' || b.primary_contact_name || ' (' || b.booking_reference || ').', true);
  insert into public.finance_activity_events (booking_id, departure_group_id, payment_id, agency_id, actor_id, actor_name, action, note, is_high_impact)
  values (b.id, b.departure_group_id, p.id, b.agency_id, p_actor_id, v_actor, 'PAYMENT_VERIFIED', 'Receipt ' || v_receipt || ' issued.', true);

  return jsonb_build_object('ok', true, 'receipt_number', v_receipt);
end;
$$;

-- 6. Reverse a completed payment, or void one that was never verified.
create or replace function public.reverse_booking_payment_atomic(p_payment_id uuid, p_reason text, p_payment_prefix text, p_actor_id uuid, p_actor_name text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_group uuid;
  p public.payments%rowtype;
  b public.departure_group_bookings%rowtype;
  v_reason text := nullif(btrim(p_reason), '');
  v_paid numeric;
  v_actor text := coalesce(nullif(btrim(p_actor_name), ''), 'Staff');
begin
  if v_reason is null then return jsonb_build_object('ok', false, 'error', 'A reversal reason is required.'); end if;
  select departure_group_id into v_group from public.payments where id = p_payment_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'That payment no longer exists.'); end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_group::text, 0));

  select * into p from public.payments where id = p_payment_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'Your role cannot reverse payments.'); end if;
  if p.status in ('REVERSED', 'VOIDED') then
    return jsonb_build_object('ok', false, 'error', 'This payment has already been reversed or voided.');
  end if;
  if p.amount <= 0 then return jsonb_build_object('ok', false, 'error', 'A reversal row cannot itself be reversed.'); end if;

  if p.status = 'PENDING_VERIFICATION' then
    -- Never reached the booking, so there is nothing to take back.
    update public.payments set status = 'VOIDED', reversal_reason = v_reason where id = p.id;
    insert into public.finance_activity_events (booking_id, departure_group_id, payment_id, agency_id, actor_id, actor_name, action, note, is_high_impact)
    values (p.booking_id, p.departure_group_id, p.id, p.agency_id, p_actor_id, v_actor, 'PAYMENT_REVERSED', 'Pending payment voided: ' || v_reason, true);
    return jsonb_build_object('ok', true);
  end if;
  if p.status <> 'COMPLETED' then
    return jsonb_build_object('ok', false, 'error', 'Only a completed or pending payment can be reversed.');
  end if;

  select * into b from public.departure_group_bookings where id = p.booking_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'That booking no longer exists.'); end if;
  if p.amount > b.amount_paid then
    return jsonb_build_object('ok', false, 'error',
      'Cannot reverse more than the ' || to_char(b.amount_paid, 'FM999,999,999,990.00') || ' already recorded.');
  end if;

  update public.payments set status = 'REVERSED' where id = p.id and status = 'COMPLETED';
  if not found then raise exception 'The payment was changed by someone else' using errcode = '40001'; end if;
  insert into public.payments (payment_reference, booking_id, departure_group_id, agency_id, amount, currency, paid_at, method, status,
    reverses_payment_id, reversal_reason, recorded_by, recorded_by_name)
  values (
    public.next_finance_reference_number('payments:payment_reference', p_payment_prefix, extract(year from (now() at time zone 'Asia/Colombo'))::integer),
    p.booking_id, p.departure_group_id, p.agency_id, -p.amount, p.currency, now(), p.method, 'REVERSED', p.id, v_reason, p_actor_id, v_actor);

  v_paid := b.amount_paid - p.amount;
  -- A cancelled booking owes nothing, so taking money back must not bring its debt back.
  update public.departure_group_bookings
     set amount_paid = v_paid,
         outstanding_balance = case when booking_status = 'CANCELLED' then 0 else greatest(total_booking_value - v_paid, 0) end
   where id = b.id;
  if not found then raise exception 'The booking could not be updated' using errcode = '42501'; end if;
  perform public.refresh_booking_payment_projection(b.id);
  perform public.shift_pilgrim_payment_milestones(b.id, -p.amount, v_actor);

  insert into public.departure_group_activity_logs (departure_group_id, agency_id, actor_id, actor_name_snapshot, action_type, entity_type, entity_id,
    before_value, after_value, message, is_high_impact)
  values (b.departure_group_id, b.agency_id, p_actor_id, v_actor, 'PAYMENT_REVERSED', 'PAYMENT', b.id,
    jsonb_build_object('amount_paid', b.amount_paid), jsonb_build_object('amount_paid', v_paid),
    'Reversed ' || p.currency || ' ' || to_char(p.amount, 'FM999,999,999,990.00') || ' for ' || b.primary_contact_name || ' (' || b.booking_reference ||
      '). Reason: ' || v_reason, true);
  insert into public.finance_activity_events (booking_id, departure_group_id, payment_id, agency_id, actor_id, actor_name, action, note, is_high_impact)
  values (b.id, b.departure_group_id, p.id, b.agency_id, p_actor_id, v_actor, 'PAYMENT_REVERSED', v_reason, true);

  return jsonb_build_object('ok', true);
end;
$$;

-- 7. Open a refund request, never for more than the booking has paid less what is already requested.
create or replace function public.create_refund_request_atomic(
  p_booking_id uuid, p_departure_group_id uuid, p_amount numeric, p_reason text, p_reason_note text, p_actor_id uuid, p_actor_name text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  b public.departure_group_bookings%rowtype;
  v_available numeric;
  v_reference text;
  v_id uuid;
  v_note text := nullif(btrim(p_reason_note), '');
  v_actor text := coalesce(nullif(btrim(p_actor_name), ''), 'Staff');
begin
  if p_amount is null or p_amount <= 0 then return jsonb_build_object('ok', false, 'error', 'Enter a refund amount greater than zero.'); end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_departure_group_id::text, 0));
  select * into b from public.departure_group_bookings where id = p_booking_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'That booking no longer exists.'); end if;
  if b.departure_group_id is distinct from p_departure_group_id then
    return jsonb_build_object('ok', false, 'error', 'That booking does not belong to the selected departure group.');
  end if;

  select b.amount_paid - coalesce(sum(r.amount), 0) into v_available
    from public.refund_requests r
   where r.booking_id = b.id and r.status in ('PENDING_APPROVAL', 'APPROVED');
  if p_amount > v_available then
    return jsonb_build_object('ok', false, 'error',
      'Cannot request more than the ' || to_char(greatest(v_available, 0), 'FM999,999,999,990.00') || ' available to refund on this booking.');
  end if;

  v_reference := public.next_finance_reference_number('refund_requests:reference', 'REF', extract(year from (now() at time zone 'Asia/Colombo'))::integer);
  insert into public.refund_requests (reference, booking_id, departure_group_id, agency_id, reason, reason_note, amount, currency, requested_by, requested_by_name)
  values (v_reference, b.id, b.departure_group_id, b.agency_id, p_reason, v_note, p_amount, coalesce(b.currency, 'LKR'), p_actor_id, v_actor)
  returning id into v_id;
  insert into public.finance_activity_events (booking_id, departure_group_id, agency_id, actor_id, actor_name, action, to_value, note, is_high_impact)
  values (b.id, b.departure_group_id, b.agency_id, p_actor_id, v_actor, 'REFUND_REQUESTED', p_amount::text, coalesce(v_note, p_reason), true);

  return jsonb_build_object('ok', true, 'refund_request_id', v_id, 'reference', v_reference);
end;
$$;

-- 8. Pay an approved refund exactly once.
create or replace function public.pay_booking_refund_atomic(
  p_refund_request_id uuid, p_method text, p_reference_number text, p_note text, p_payment_prefix text, p_actor_id uuid, p_actor_name text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_group uuid;
  r public.refund_requests%rowtype;
  b public.departure_group_bookings%rowtype;
  v_paid numeric;
  v_reference text;
  v_payment_id uuid;
  v_note text := nullif(btrim(p_note), '');
  v_actor text := coalesce(nullif(btrim(p_actor_name), ''), 'Staff');
begin
  select departure_group_id into v_group from public.refund_requests where id = p_refund_request_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'That refund request no longer exists.'); end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_group::text, 0));

  select * into r from public.refund_requests where id = p_refund_request_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'Your role cannot pay out refunds.'); end if;
  if r.status <> 'APPROVED' then return jsonb_build_object('ok', false, 'error', 'Only an approved refund request can be paid out.'); end if;
  select * into b from public.departure_group_bookings where id = r.booking_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'That booking no longer exists.'); end if;
  if r.amount > b.amount_paid then
    return jsonb_build_object('ok', false, 'error',
      'Cannot refund more than the ' || to_char(b.amount_paid, 'FM999,999,999,990.00') || ' this booking has paid.');
  end if;

  v_reference := public.next_finance_reference_number('payments:payment_reference', p_payment_prefix, extract(year from (now() at time zone 'Asia/Colombo'))::integer);
  insert into public.payments (payment_reference, booking_id, departure_group_id, agency_id, amount, currency, paid_at, method, reference_number, status,
    internal_note, recorded_by, recorded_by_name)
  values (v_reference, b.id, b.departure_group_id, b.agency_id, -r.amount, r.currency, now(), p_method, nullif(btrim(p_reference_number), ''), 'REFUNDED',
    v_note, p_actor_id, v_actor)
  returning id into v_payment_id;
  update public.refund_requests set status = 'PAID', payout_payment_id = v_payment_id where id = r.id and status = 'APPROVED';
  if not found then raise exception 'The refund request was changed by someone else' using errcode = '40001'; end if;

  v_paid := b.amount_paid - r.amount;
  update public.departure_group_bookings
     set amount_paid = v_paid,
         outstanding_balance = case when booking_status = 'CANCELLED' then 0 else greatest(total_booking_value - v_paid, 0) end
   where id = b.id;
  if not found then raise exception 'The booking could not be updated' using errcode = '42501'; end if;
  perform public.refresh_booking_payment_projection(b.id, true);
  perform public.shift_pilgrim_payment_milestones(b.id, -r.amount, v_actor);

  insert into public.departure_group_activity_logs (departure_group_id, agency_id, actor_id, actor_name_snapshot, action_type, entity_type, entity_id,
    before_value, after_value, message, is_high_impact)
  values (b.departure_group_id, b.agency_id, p_actor_id, v_actor, 'PAYMENT_REFUND_PAID', 'PAYMENT', b.id,
    jsonb_build_object('amount_paid', b.amount_paid), jsonb_build_object('amount_paid', v_paid),
    'Refund of ' || r.currency || ' ' || to_char(r.amount, 'FM999,999,999,990.00') || ' paid to ' || b.primary_contact_name || ' (' || b.booking_reference || ').', true);
  insert into public.finance_activity_events (booking_id, departure_group_id, payment_id, agency_id, actor_id, actor_name, action, to_value, note, is_high_impact)
  values (b.id, b.departure_group_id, v_payment_id, b.agency_id, p_actor_id, v_actor, 'REFUND_PAID', r.amount::text,
    coalesce(v_note, 'Refund ' || r.reference || ' paid via ' || p_method || '.'), true);

  return jsonb_build_object('ok', true, 'payment_id', v_payment_id, 'payment_reference', v_reference);
end;
$$;

revoke all on function public.refresh_booking_payment_projection(uuid, boolean) from public, anon;
revoke all on function public.shift_pilgrim_payment_milestones(uuid, numeric, text) from public, anon;
revoke all on function public.verify_booking_payment_atomic(uuid, text, uuid, text) from public, anon;
revoke all on function public.reverse_booking_payment_atomic(uuid, text, text, uuid, text) from public, anon;
revoke all on function public.create_refund_request_atomic(uuid, uuid, numeric, text, text, uuid, text) from public, anon;
revoke all on function public.pay_booking_refund_atomic(uuid, text, text, text, text, uuid, text) from public, anon;
grant execute on function public.refresh_booking_payment_projection(uuid, boolean) to authenticated;
grant execute on function public.shift_pilgrim_payment_milestones(uuid, numeric, text) to authenticated;
grant execute on function public.verify_booking_payment_atomic(uuid, text, uuid, text) to authenticated;
grant execute on function public.reverse_booking_payment_atomic(uuid, text, text, uuid, text) to authenticated;
grant execute on function public.create_refund_request_atomic(uuid, uuid, numeric, text, text, uuid, text) to authenticated;
grant execute on function public.pay_booking_refund_atomic(uuid, text, text, text, text, uuid, text) to authenticated;
