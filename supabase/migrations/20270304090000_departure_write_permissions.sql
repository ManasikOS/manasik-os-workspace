-- Departure groups: the database now refuses writes the app already refuses.
--
-- Until now any signed-in member of an agency could write most departure tables straight through the API, whatever their role. This adds RESTRICTIVE policies on top
-- of the existing ones (which keep the agency and guide scoping), so nothing here can widen access:
--   * a role with no departure work (CEO, GUIDE, HR, unless a custom role grants some) cannot write operational rows;
--   * selling prices and cost estimates need a pricing capability;
--   * charges and deviations need a booking or customisation capability;
--   * deleting a departure group needs createGroup;
--   * the paid amount on an existing booking is changed only by ADMIN or FINANCE, the same people who can write `payments`.
-- Reads are unchanged. Tasks and the activity trail are unchanged. The service role and SECURITY DEFINER functions are unaffected.
--
-- departure_tier_default_capability must match CAPABILITIES in lib/access/departure-groups-access.ts; lib/security/departure-write-permissions-migration.test.ts
-- compares them.
--
-- Idempotent. Rollback: drop the policies named "departure write ..." , the trigger departure_group_bookings_guard_amount_paid and the four functions.

create or replace function public.departure_tier_default_capability(p_role text, p_key text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(
    case p_role
      when 'ADMIN' then p_key = any (array['createGroup', 'editGroupDetails', 'overrideCapacityAndPrice', 'addBookings', 'cancelBookings', 'manageTravellerCustomisations', 'approveDiscounts', 'manageFlights', 'manageAccommodation', 'manageTransport', 'manageRooming', 'manageReadiness', 'manageDocumentsAndVisa', 'recordPayments', 'cancelOrArchiveGroup', 'unlockRoomAssignments', 'eraseTravellerData'])
      when 'CEO' then false
      when 'FINANCE' then p_key = any (array['cancelBookings', 'recordPayments', 'manageReadiness', 'approveDiscounts'])
      when 'MARKETING' then p_key = any (array['addBookings', 'manageTravellerCustomisations'])
      when 'OPERATIONS' then p_key = any (array['createGroup', 'editGroupDetails', 'manageFlights', 'manageAccommodation', 'manageTransport', 'manageRooming', 'manageReadiness', 'manageDocumentsAndVisa', 'addBookings', 'cancelBookings', 'manageTravellerCustomisations'])
      when 'VISA' then p_key = any (array['manageFlights', 'manageAccommodation', 'manageTransport', 'manageRooming', 'manageReadiness', 'manageDocumentsAndVisa', 'manageTravellerCustomisations'])
      else false
    end,
    false)
$$;

-- The same order the app uses: the custom role's saved value if it has one for the key (only boolean true grants), otherwise the base tier's default.
create or replace function public.has_departure_capability(variadic p_keys text[])
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role text := public.current_staff_role();
  v_caps jsonb;
begin
  if v_role is null then
    return false;
  end if;

  select rp.capabilities into v_caps
    from public.staff_profiles sp
    join public.role_permissions rp on rp.role_id = sp.role_id and rp.module = 'departure_groups'
   where sp.id = auth.uid();

  return exists (
    select 1 from unnest(p_keys) as k(key)
     where case
       when v_caps is null or jsonb_typeof(v_caps) <> 'object' or not (v_caps ? k.key) then public.departure_tier_default_capability(v_role, k.key)
       else (v_caps -> k.key) = 'true'::jsonb
     end);
end;
$$;

-- Deliberately wide: other modules (pilgrims, visa, documents, operations, team) write these tables under their own capabilities. It shuts out only the people who
-- have no departure work anywhere. A custom CEO or GUIDE role that was granted some keeps it.
create or replace function public.departure_can_write()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.staff_role_in('ADMIN', 'OPERATIONS', 'VISA', 'FINANCE', 'MARKETING')
    or public.has_departure_capability('createGroup', 'editGroupDetails', 'overrideCapacityAndPrice', 'addBookings', 'cancelBookings', 'manageTravellerCustomisations',
         'approveDiscounts', 'manageFlights', 'manageAccommodation', 'manageTransport', 'manageRooming', 'manageReadiness', 'manageDocumentsAndVisa', 'recordPayments')
    or exists (
      select 1
        from public.staff_profiles sp
        join public.role_permissions rp on rp.role_id = sp.role_id and rp.module in ('pilgrims', 'visa')
       where sp.id = auth.uid()
         and exists (
           select 1 from jsonb_each(rp.capabilities) c
            where c.value = 'true'::jsonb
              and c.key = any (array['createPilgrim', 'editPersonalDetails', 'uploadDocuments', 'verifyDocuments', 'manageVisa', 'manageTravelAndRooming',
                    'moveOrCancelPilgrim', 'markSubmitted', 'recordIssuedVisa', 'recordRejection'])))
$$;

revoke all on function public.departure_tier_default_capability(text, text) from public, anon;
revoke all on function public.has_departure_capability(text[]) from public, anon;
revoke all on function public.departure_can_write() from public, anon;
grant execute on function public.departure_tier_default_capability(text, text) to authenticated, service_role;
grant execute on function public.has_departure_capability(text[]) to authenticated, service_role;
grant execute on function public.departure_can_write() to authenticated, service_role;

do $$
declare
  t record;
  v_check text;
begin
  for t in
    select * from (values
      ('departure_groups', 'public.departure_can_write()'),
      ('departure_group_package_snapshots', 'public.departure_can_write()'),
      ('departure_group_flights', 'public.departure_can_write()'),
      ('departure_group_flight_legs', 'public.departure_can_write()'),
      ('departure_group_accommodations', 'public.departure_can_write()'),
      ('departure_group_rooms', 'public.departure_can_write()'),
      ('departure_group_transports', 'public.departure_can_write()'),
      ('departure_group_bookings', 'public.departure_can_write()'),
      ('departure_group_pilgrims', 'public.departure_can_write()'),
      ('departure_group_pilgrim_documents', 'public.departure_can_write()'),
      ('departure_group_room_assignments', 'public.departure_can_write()'),
      ('departure_group_readiness_items', 'public.departure_can_write()'),
      ('departure_group_pricing', $c$public.has_departure_capability('createGroup', 'editGroupDetails', 'overrideCapacityAndPrice')$c$),
      ('departure_group_cost_estimates', $c$public.has_departure_capability('createGroup', 'editGroupDetails', 'overrideCapacityAndPrice')$c$),
      ('departure_group_pilgrim_charges', $c$public.has_departure_capability('createGroup', 'editGroupDetails', 'overrideCapacityAndPrice', 'addBookings', 'cancelBookings', 'manageTravellerCustomisations', 'approveDiscounts')$c$),
      ('departure_group_pilgrim_deviations', $c$public.has_departure_capability('addBookings', 'cancelBookings', 'manageTravellerCustomisations', 'approveDiscounts')$c$)
    ) as x(name, allowed)
  loop
    -- Wrapped in a scalar subquery so it is evaluated once per statement, not once per row.
    v_check := format('(select %s)', t.allowed);
    execute format('drop policy if exists "departure write insert" on public.%I', t.name);
    execute format('create policy "departure write insert" on public.%I as restrictive for insert to authenticated with check (%s)', t.name, v_check);
    execute format('drop policy if exists "departure write update" on public.%I', t.name);
    execute format('create policy "departure write update" on public.%I as restrictive for update to authenticated using (%s) with check (%s)', t.name, v_check, v_check);
    execute format('drop policy if exists "departure write delete" on public.%I', t.name);
    execute format('create policy "departure write delete" on public.%I as restrictive for delete to authenticated using (%s)', t.name, v_check);
  end loop;
end $$;

-- Erasing a whole group (bookings, travellers and trail cascade with it) is not "any writer".
drop policy if exists "departure write delete" on public.departure_groups;
create policy "departure write delete" on public.departure_groups as restrictive for delete to authenticated
  using ((select public.has_departure_capability('createGroup')));

-- A policy cannot compare old and new values, so the paid amount needs a trigger. A new booking may still carry the deposit taken with it.
create or replace function public.guard_booking_amount_paid()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.amount_paid is distinct from old.amount_paid and auth.uid() is not null and not public.staff_role_in('ADMIN', 'FINANCE') then
    raise exception 'Only Admin or Finance can change the amount paid on a booking.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists departure_group_bookings_guard_amount_paid on public.departure_group_bookings;
create trigger departure_group_bookings_guard_amount_paid
  before update of amount_paid on public.departure_group_bookings
  for each row execute function public.guard_booking_amount_paid();

notify pgrst, 'reload schema';
