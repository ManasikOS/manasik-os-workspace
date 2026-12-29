begin;

-- Staff access helpers, session revocation, portal helpers, agent submissions, support logging and service add-on writes (20270217090100).
-- One transaction, rolled back. Expect zero rows from finish() when every assertion passes.

create extension if not exists pgtap with schema extensions;
select plan(30);

insert into public.agencies (id, name, slug, status) values
  ('a0000000-0000-4000-8000-000000000e01', 'Access Agency', 'access-agency', 'ACTIVE'),
  ('b0000000-0000-4000-8000-000000000e02', 'Access Other', 'access-other', 'ACTIVE');

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select ('a1000000-0000-4000-8000-000000000e' || n)::uuid, 'authenticated', 'authenticated', 'u' || n || '@access.test', '', now(), '{}', '{}', now(), now()
from unnest(array['01','02','03','04','05','06','07','11','12','21','31']) n;

insert into public.staff_profiles (id, agency_id, full_name, email, role, status, access_starts_on, access_ends_on)
select ('a1000000-0000-4000-8000-000000000e' || n)::uuid, 'a0000000-0000-4000-8000-000000000e01', 'Staff ' || n, 'u' || n || '@access.test', role, status, starts, ends
from (values
  ('01', 'ADMIN', 'ACTIVE', null::date, (now() at time zone 'Asia/Colombo')::date),
  ('02', 'ADMIN', 'INVITED', null, null),
  ('03', 'ADMIN', 'DEACTIVATED', null, null),
  ('04', 'ADMIN', 'SEASONAL_INACTIVE', null, null),
  ('05', 'ADMIN', 'ACTIVE', (now() at time zone 'Asia/Colombo')::date + 1, null),
  ('06', 'ADMIN', 'ACTIVE', null, (now() at time zone 'Asia/Colombo')::date - 1),
  ('07', 'MARKETING', 'ACTIVE', null, null)
) as s(n, role, status, starts, ends);

insert into auth.sessions (id, user_id) select gen_random_uuid(), u::uuid from unnest(array['a1000000-0000-4000-8000-000000000e03', 'a1000000-0000-4000-8000-000000000e03', 'a1000000-0000-4000-8000-000000000e01']) u;

insert into public.pilgrims (id, agency_id, reference, full_name, portal_user_id) values
  ('a3000000-0000-4000-8000-000000000e11', 'a0000000-0000-4000-8000-000000000e01', 'PLG-E1', 'Active Pilgrim', 'a1000000-0000-4000-8000-000000000e11'),
  ('a3000000-0000-4000-8000-000000000e12', 'a0000000-0000-4000-8000-000000000e01', 'PLG-E2', 'Revoked Pilgrim', 'a1000000-0000-4000-8000-000000000e12');
insert into public.portal_accounts (agency_id, pilgrim_id, status) values
  ('a0000000-0000-4000-8000-000000000e01', 'a3000000-0000-4000-8000-000000000e11', 'ACTIVE'),
  ('a0000000-0000-4000-8000-000000000e01', 'a3000000-0000-4000-8000-000000000e12', 'REVOKED');

insert into public.sales_agents (id, agency_id, name, created_by_name, status, portal_user_id) values
  ('a4000000-0000-4000-8000-000000000e21', 'a0000000-0000-4000-8000-000000000e01', 'Agent', 'Staff', 'ACTIVE', 'a1000000-0000-4000-8000-000000000e21'),
  ('a4000000-0000-4000-8000-000000000e31', 'a0000000-0000-4000-8000-000000000e01', 'Suspended', 'Staff', 'SUSPENDED', 'a1000000-0000-4000-8000-000000000e31');

insert into public.platform_admins (user_id) values ('a1000000-0000-4000-8000-000000000e21');

-- Staff ------------------------------------------------------------------------------------------------------------------------------
create function pg_temp.who(n text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000e' || n || '","role":"authenticated"}', true);
  return coalesce(public.current_staff_role(), '-') || '/' || case when public.current_agency_id() is null then '-' else 'agency' end;
end $$;

select is(pg_temp.who('01'), 'ADMIN/agency', 'Active staff keep access on their last day');
select is(pg_temp.who('02'), 'ADMIN/agency', 'Invited staff keep working');
select is(pg_temp.who('03'), '-/-', 'Deactivated staff have none');
select is(pg_temp.who('04'), '-/-', 'Seasonal-inactive staff have none');
select is(pg_temp.who('05'), '-/-', 'Access has not started yet');
select is(pg_temp.who('06'), '-/-', 'Access has ended');

-- Sessions ---------------------------------------------------------------------------------------------------------------------------
select ok(not has_function_privilege('authenticated', 'public.revoke_staff_sessions(uuid,uuid)', 'execute'), 'Signed-in users cannot revoke sessions');
select ok(not has_function_privilege('anon', 'public.revoke_staff_sessions(uuid,uuid)', 'execute'), 'nor can anonymous callers');
set local role service_role;
select throws_ok($$select public.revoke_staff_sessions('a1000000-0000-4000-8000-000000000e03', 'b0000000-0000-4000-8000-000000000e02')$$, '42501', null, 'Another agency''s staff are refused');
select is(public.revoke_staff_sessions('a1000000-0000-4000-8000-000000000e03', 'a0000000-0000-4000-8000-000000000e01'), 2, 'Their sessions are removed');
reset role;
select is((select count(*)::int from auth.sessions where user_id in ('a1000000-0000-4000-8000-000000000e01', 'a1000000-0000-4000-8000-000000000e03')), 1, 'and nobody else''s');

-- Pilgrims ---------------------------------------------------------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"a1000000-0000-4000-8000-000000000e11","role":"authenticated"}';
select is(public.current_portal_pilgrim_id(), 'a3000000-0000-4000-8000-000000000e11'::uuid, 'An active portal account resolves');
select is((select count(*)::int from public.pilgrims), 1, 'and reads its own record');
set local "request.jwt.claims" = '{"sub":"a1000000-0000-4000-8000-000000000e12","role":"authenticated"}';
select is(public.current_portal_pilgrim_id(), null, 'A revoked account does not');
select is((select count(*)::int from public.pilgrims), 0, 'and reads nothing');
update public.portal_accounts set status = 'ACTIVE';
reset role;
select is((select status from public.portal_accounts where pilgrim_id = 'a3000000-0000-4000-8000-000000000e12'), 'REVOKED', 'A pilgrim cannot un-revoke themselves');

-- Agents -----------------------------------------------------------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"a1000000-0000-4000-8000-000000000e21","role":"authenticated"}';
select lives_ok($$insert into public.agent_booking_submissions (agency_id, sales_agent_id, lead_name, submitted_by_name)
  values ('b0000000-0000-4000-8000-000000000e02', 'a4000000-0000-4000-8000-000000000e21', 'Prospect', 'Agent')$$, 'An active agent submits a prospect');
select is((select agency_id from public.agent_booking_submissions where lead_name = 'Prospect'), 'a0000000-0000-4000-8000-000000000e01'::uuid, 'in their own agency whatever they sent');
select throws_ok($$insert into public.agent_booking_submissions (sales_agent_id, lead_name, submitted_by_name, status)
  values ('a4000000-0000-4000-8000-000000000e21', 'Jump', 'Agent', 'CONVERTED')$$, '42501', null, 'but cannot set the status');
set local "request.jwt.claims" = '{"sub":"a1000000-0000-4000-8000-000000000e31","role":"authenticated"}';
select throws_ok($$insert into public.agent_booking_submissions (sales_agent_id, lead_name, submitted_by_name)
  values ('a4000000-0000-4000-8000-000000000e31', 'No', 'Suspended')$$, '42501', null, 'A suspended agent cannot submit');
reset role;
insert into public.agent_booking_submissions (agency_id, sales_agent_id, lead_name, submitted_by_name)
  values ('a0000000-0000-4000-8000-000000000e01', 'a4000000-0000-4000-8000-000000000e31', 'Old prospect', 'Suspended');
set local role authenticated;
select is((select count(*)::int from public.agent_booking_submissions), 0, 'nor read earlier submissions');
select is((select status from public.sales_agents), 'SUSPENDED', 'but can see that they are suspended');

-- Support access ---------------------------------------------------------------------------------------------------------------------
set local "request.jwt.claims" = '{"sub":"a1000000-0000-4000-8000-000000000e21","role":"authenticated"}';
select lives_ok($$select public.log_support_access('a0000000-0000-4000-8000-000000000e01', 'Ticket 1')$$, 'A platform operator can log access');
reset role;
select is((select count(*)::int from public.settings_activity_logs where agency_id = 'a0000000-0000-4000-8000-000000000e01' and event_type = 'SUPPORT_ACCESS'), 1, 'against the visited agency');

-- Service add-ons --------------------------------------------------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"a1000000-0000-4000-8000-000000000e01","role":"authenticated"}';
select lives_ok($$insert into public.agency_service_addons (code, name) values ('E-ADMIN', 'Wheelchair')$$, 'An administrator adds a service add-on');
set local "request.jwt.claims" = '{"sub":"a1000000-0000-4000-8000-000000000e07","role":"authenticated"}';
select throws_ok($$insert into public.agency_service_addons (code, name) values ('E-SALES', 'No')$$, '42501', null, 'Marketing cannot add one');
update public.agency_service_addons set name = 'Changed' where code = 'E-ADMIN';
select is((select name from public.agency_service_addons where code = 'E-ADMIN'), 'Wheelchair', 'nor change one, but can read it');
set local "request.jwt.claims" = '{"sub":"a1000000-0000-4000-8000-000000000e03","role":"authenticated"}';
select is((select count(*)::int from public.agency_service_addons), 0, 'A deactivated administrator reads nothing');

reset role;
select ok(not has_function_privilege('anon', 'public.current_portal_pilgrim_id()', 'execute'), 'Anonymous callers cannot use the portal helper');
select ok(not has_function_privilege('anon', 'public.log_support_access(uuid,text,text)', 'execute'), 'nor the support log');

select * from finish();
rollback;
