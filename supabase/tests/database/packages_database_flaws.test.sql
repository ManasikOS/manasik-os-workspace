begin;

-- Migration 20270228090000. Fixtures: one agency; ADMIN `a`, OPERATIONS `o` and `p`; one live package, one archived package.
-- One transaction, rolled back. Expect zero rows from finish() when every assertion passes.

create extension if not exists pgtap with schema extensions;
select plan(22);

insert into public.agencies (id, name, slug, status) values
  ('a1000000-0000-4000-8000-0000000000f1', 'Pkg Flaws Agency', 'pkg-flaws', 'ACTIVE');
insert into public.agency_settings (agency_id) values ('a1000000-0000-4000-8000-0000000000f1') on conflict (agency_id) do nothing;

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('a2000000-0000-4000-8000-0000000000f1', 'authenticated', 'authenticated', 'a@pkgflaws.test', '', now(), '{}', '{}', now(), now()),
  ('a3000000-0000-4000-8000-0000000000f1', 'authenticated', 'authenticated', 'o@pkgflaws.test', '', now(), '{}', '{}', now(), now()),
  ('a4000000-0000-4000-8000-0000000000f1', 'authenticated', 'authenticated', 'p@pkgflaws.test', '', now(), '{}', '{}', now(), now());
insert into public.staff_profiles (id, agency_id, full_name, email, role, status) values
  ('a2000000-0000-4000-8000-0000000000f1', 'a1000000-0000-4000-8000-0000000000f1', 'Admin A', 'a@pkgflaws.test', 'ADMIN', 'ACTIVE'),
  ('a3000000-0000-4000-8000-0000000000f1', 'a1000000-0000-4000-8000-0000000000f1', 'Ops O', 'o@pkgflaws.test', 'OPERATIONS', 'ACTIVE'),
  ('a4000000-0000-4000-8000-0000000000f1', 'a1000000-0000-4000-8000-0000000000f1', 'Ops P', 'p@pkgflaws.test', 'OPERATIONS', 'ACTIVE');

insert into public.packages (id, agency_id, owner_id, title, status) values
  ('a5000000-0000-4000-8000-0000000000f1', 'a1000000-0000-4000-8000-0000000000f1', 'a2000000-0000-4000-8000-0000000000f1', 'Live', 'Open for Sale');
insert into public.packages (id, agency_id, owner_id, title, status, archived_at) values
  ('a6000000-0000-4000-8000-0000000000f1', 'a1000000-0000-4000-8000-0000000000f1', 'a2000000-0000-4000-8000-0000000000f1', 'Archived', 'Archived', now());

insert into public.departure_groups (id, agency_id, group_name, group_code, departure_date, return_date, capacity, package_template_id, group_status) values
  ('a7000000-0000-4000-8000-0000000000f1', 'a1000000-0000-4000-8000-0000000000f1', 'Done', 'PF-1', '2026-01-01', '2026-01-10', 40, 'a5000000-0000-4000-8000-0000000000f1', 'COMPLETED'),
  ('a7000000-0000-4000-8000-0000000000f2', 'a1000000-0000-4000-8000-0000000000f1', 'Shut', 'PF-2', '2026-02-01', '2026-02-10', 30, 'a5000000-0000-4000-8000-0000000000f1', 'CLOSED');

-- 6. Finished groups are counted, not live
select results_eq(
  $$select group_count, live_group_count, seats_capacity from public.package_usage where package_id = 'a5000000-0000-4000-8000-0000000000f1'$$,
  $$values (2::bigint, 0::bigint, 0::bigint)$$, 'COMPLETED and CLOSED groups count in group_count only');

-- 3. No group on an archived package
select throws_ok(
  $$insert into public.departure_groups (agency_id, group_name, group_code, departure_date, return_date, capacity, package_template_id)
    values ('a1000000-0000-4000-8000-0000000000f1', 'Late', 'PF-3', '2027-01-01', '2027-01-10', 10, 'a6000000-0000-4000-8000-0000000000f1')$$,
  '22023', 'This package is archived. Restore it before adding departure groups to it.', 'A new group cannot use an archived package');
select throws_ok(
  $$update public.departure_groups set package_template_id = 'a6000000-0000-4000-8000-0000000000f1' where id = 'a7000000-0000-4000-8000-0000000000f1'$$,
  '22023', null, 'An existing group cannot be moved to an archived package');

-- 1. agency_settings
select ok(not has_table_privilege('authenticated', 'public.agency_settings', 'insert') and not has_table_privilege('authenticated', 'public.agency_settings', 'delete'),
  'Signed-in users cannot insert or delete agency settings');
select ok(has_table_privilege('authenticated', 'public.agency_settings', 'update'), 'and can still update them');

-- 9, 10
select has_index('public', 'package_change_requests', 'package_change_requests_applied_version_idx', 'applied_version_id is indexed');
select has_index('public', 'packages', 'packages_published_version_idx', 'published_version_id is indexed');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"a2000000-0000-4000-8000-0000000000f1","role":"authenticated"}';

select throws_ok($$delete from public.agency_settings where agency_id = 'a1000000-0000-4000-8000-0000000000f1'$$, '42501', null, 'An ADMIN cannot delete the settings row');
select throws_ok($$update public.packages set title = repeat('x', 1001) where id = 'a5000000-0000-4000-8000-0000000000f1'$$, '23514', null, 'An oversized title is refused');
select lives_ok($$update public.packages set title = repeat('x', 200), description = repeat('y', 5000) where id = 'a5000000-0000-4000-8000-0000000000f1'$$,
  'Text at the application limits is accepted');

-- 4, 5
select is((select count(*)::int from public.list_packages_with_usage()), 2, 'The list still returns both packages');
select is((select group_count::int from public.list_packages_with_usage() where id = 'a5000000-0000-4000-8000-0000000000f1'), 2, 'with their usage');
select is((select group_count::int from public.list_packages_with_usage() where id = 'a6000000-0000-4000-8000-0000000000f1'), 0, 'and zero for a package with no groups');

-- 2. Identical content is not versioned twice (close and reopen)
select lives_ok($$select public.close_package_sales('a5000000-0000-4000-8000-0000000000f1'); select public.reopen_package('a5000000-0000-4000-8000-0000000000f1')$$, 'First reopen');
select lives_ok($$select public.close_package_sales('a5000000-0000-4000-8000-0000000000f1'); select public.reopen_package('a5000000-0000-4000-8000-0000000000f1')$$, 'Second reopen');
select is((select count(*)::int from public.package_versions where package_id = 'a5000000-0000-4000-8000-0000000000f1'), 1, 'Reopening unchanged content keeps one version');

-- 7. Superseding
set local "request.jwt.claims" = '{"sub":"a3000000-0000-4000-8000-0000000000f1","role":"authenticated"}';
select lives_ok(
  $$select set_config('test.req', public.submit_package_change('a5000000-0000-4000-8000-0000000000f1', '{"payment_terms":"One"}'::jsonb,
      (select updated_at from public.packages where id = 'a5000000-0000-4000-8000-0000000000f1'), 'first')->>'request_id', true)$$,
  'O makes a request');
set local "request.jwt.claims" = '{"sub":"a4000000-0000-4000-8000-0000000000f1","role":"authenticated"}';
select throws_ok(
  $$select public.submit_package_change('a5000000-0000-4000-8000-0000000000f1', '{"payment_terms":"Two"}'::jsonb,
      (select updated_at from public.packages where id = 'a5000000-0000-4000-8000-0000000000f1'), 'second', true)$$,
  '42501', 'Only the requester or an approver can replace a waiting change.', 'Another editor cannot supersede it');
set local "request.jwt.claims" = '{"sub":"a3000000-0000-4000-8000-0000000000f1","role":"authenticated"}';
select lives_ok(
  $$select public.submit_package_change('a5000000-0000-4000-8000-0000000000f1', '{"payment_terms":"Two"}'::jsonb,
      (select updated_at from public.packages where id = 'a5000000-0000-4000-8000-0000000000f1'), 'second', true)$$,
  'The requester can supersede their own');
select ok((select status = 'SUPERSEDED' and decided_by = 'a3000000-0000-4000-8000-0000000000f1' and decided_at is not null
             from public.package_change_requests where id = current_setting('test.req')::uuid), 'Who superseded it is recorded');

-- 8. decide still works
set local "request.jwt.claims" = '{"sub":"a2000000-0000-4000-8000-0000000000f1","role":"authenticated"}';
select is(
  public.decide_package_change((select id from public.package_change_requests where status = 'PENDING' and package_id = 'a5000000-0000-4000-8000-0000000000f1'), true)->>'status',
  'APPROVED', 'An approver can still approve');
select throws_ok($$select public.decide_package_change(gen_random_uuid(), true)$$, 'P0002', 'That change request no longer exists.', 'An unknown request is reported as before');

select * from finish();
rollback;
