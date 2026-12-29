-- Access checks that the app enforced but the database did not, found in the December 2026 audit. Row-level security is reachable with any
-- signed-in token, so the database has to say the same thing as the screens.
--
-- 1. current_staff_role() / current_agency_id() answered for any staff row. A deactivated or seasonal-inactive person, or one outside their
--    access dates (Colombo calendar), kept full database access while their token lived. INVITED still works: accepting an invitation needs it.
-- 2. revoke_staff_sessions(): the app ends a person's sessions on deactivation; only the service role may call it.
-- 3. Portal helpers: a pilgrim needs an ACTIVE portal account and an agent an ACTIVE record. A suspended agent can still read their own
--    sales_agents row, which is how the portal knows to say they are suspended. Pilgrims could also UPDATE their own portal_accounts row, so a
--    revoked pilgrim could set it back to ACTIVE; sign-in writes it with the service role, so the policy is dropped.
-- 4. Agent submissions trusted the agency and status the agent sent.
-- 5. log_support_access() failed for a platform operator: settings_activity_logs.agency_id defaults to the caller's agency, and they have none.
-- 6. Any signed-in staff member could change the service add-on price list; only roles that edit operational settings may
--    (lib/access/settings-access.ts: ADMIN, OPERATIONS).
--
-- Reverse: re-apply the function and policy bodies from the earlier migrations and drop the new function, trigger and policy check.

create or replace function public.current_staff_role() returns text
  language sql stable security definer set search_path = public as $$
  select role
  from public.staff_profiles
  where id = auth.uid()
    and status not in ('DEACTIVATED', 'SEASONAL_INACTIVE')
    and (access_starts_on is null or access_starts_on <= (now() at time zone 'Asia/Colombo')::date)
    and (access_ends_on is null or access_ends_on >= (now() at time zone 'Asia/Colombo')::date)
$$;

revoke all on function public.current_staff_role() from public, anon;
grant execute on function public.current_staff_role() to authenticated, service_role;

create or replace function public.current_agency_id() returns uuid
  language sql stable security definer set search_path = public as $$
  select sp.agency_id
  from public.staff_profiles sp
  join public.agencies a on a.id = sp.agency_id
  where sp.id = auth.uid() and a.status = 'ACTIVE'
    and sp.status not in ('DEACTIVATED', 'SEASONAL_INACTIVE')
    and (sp.access_starts_on is null or sp.access_starts_on <= (now() at time zone 'Asia/Colombo')::date)
    and (sp.access_ends_on is null or sp.access_ends_on >= (now() at time zone 'Asia/Colombo')::date)
$$;

revoke all on function public.current_agency_id() from public, anon;
grant execute on function public.current_agency_id() to authenticated, service_role;

create or replace function public.revoke_staff_sessions(p_staff_id uuid, p_agency_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if not exists (select 1 from public.staff_profiles where id = p_staff_id and agency_id = p_agency_id) then
    raise exception 'That staff member does not belong to this agency' using errcode = '42501';
  end if;
  delete from auth.sessions where user_id = p_staff_id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.revoke_staff_sessions(uuid, uuid) from public, anon, authenticated;
grant execute on function public.revoke_staff_sessions(uuid, uuid) to service_role;

create or replace function public.current_portal_pilgrim_id() returns uuid
  language sql stable security definer set search_path = public as $$
  select p.id
  from public.pilgrims p
  join public.portal_accounts a on a.pilgrim_id = p.id and a.status = 'ACTIVE'
  where p.portal_user_id = auth.uid()
$$;

revoke all on function public.current_portal_pilgrim_id() from public, anon;
grant execute on function public.current_portal_pilgrim_id() to authenticated, service_role;

-- This one read pilgrims.portal_user_id directly and so stepped around the helper.
drop policy if exists "pilgrim read own record" on public.pilgrims;
create policy "pilgrim read own record" on public.pilgrims
  for select to authenticated using (id = (select public.current_portal_pilgrim_id()));

drop policy if exists "pilgrim update own portal_accounts" on public.portal_accounts;

create or replace function public.current_portal_agent_id() returns uuid
  language sql stable security definer set search_path = public as $$
  select id from public.sales_agents where portal_user_id = auth.uid() and status = 'ACTIVE'
$$;

revoke all on function public.current_portal_agent_id() from public, anon;
grant execute on function public.current_portal_agent_id() to authenticated, service_role;

create or replace function public.set_agent_submission_agency()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select agency_id into new.agency_id from public.sales_agents where id = new.sales_agent_id;
  return new;
end;
$$;

revoke all on function public.set_agent_submission_agency() from public, anon, authenticated;

drop trigger if exists agent_booking_submissions_set_agency on public.agent_booking_submissions;
create trigger agent_booking_submissions_set_agency
  before insert on public.agent_booking_submissions
  for each row execute function public.set_agent_submission_agency();

drop policy if exists "agent create own submissions" on public.agent_booking_submissions;
create policy "agent create own submissions" on public.agent_booking_submissions
  for insert to authenticated
  with check (
    sales_agent_id = (select public.current_portal_agent_id())
    and agency_id = (select s.agency_id from public.sales_agents s where s.id = sales_agent_id)
    and status = 'SUBMITTED'
    and converted_booking_id is null
    and reviewed_at is null
  );

create or replace function public.log_support_access(p_agency_id uuid, p_reason text, p_action text default 'VIEW')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_operator_email text;
begin
  if not public.is_platform_admin() then
    raise exception 'Not a platform operator.' using errcode = '42501';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'A reason is required for support access.' using errcode = '22004';
  end if;

  insert into public.support_sessions (operator_id, agency_id, reason, action)
  values (auth.uid(), p_agency_id, p_reason, p_action)
  returning id into v_id;

  select email into v_operator_email from auth.users where id = auth.uid();

  insert into public.settings_activity_logs
    (agency_id, actor_id, actor_name_snapshot, section, event_type, entity_type, entity_id, message)
  values (
    p_agency_id,
    auth.uid(),
    coalesce(v_operator_email, 'Platform operator'),
    'PLATFORM_SUPPORT',
    'SUPPORT_ACCESS',
    'AGENCY',
    p_agency_id::text,
    format('Platform operator accessed this workspace (%s): %s', lower(p_action), p_reason)
  );

  return v_id;
end;
$$;

revoke all on function public.log_support_access(uuid, text, text) from public, anon;
grant execute on function public.log_support_access(uuid, text, text) to authenticated, service_role;

drop policy if exists agency_service_addons_write on public.agency_service_addons;
create policy agency_service_addons_write on public.agency_service_addons
  for all to authenticated
  using (agency_id = (select public.current_agency_id()) and public.staff_role_in('ADMIN', 'OPERATIONS'))
  with check (agency_id = (select public.current_agency_id()) and public.staff_role_in('ADMIN', 'OPERATIONS'));
