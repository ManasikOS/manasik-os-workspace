begin;

-- Writes the app refuses are refused by the database too (20270304090000). One transaction, rolled back.

create extension if not exists pgtap with schema extensions;
select plan(13);

insert into public.agencies (id, name, slug, status) values ('a0000000-0000-4000-8000-0000000000d1', 'Write Permission Agency', 'write-permission-agency', 'ACTIVE');
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('d1000000-0000-4000-8000-0000000000d1', 'authenticated', 'authenticated', 'admin@dwp.test', '', now(), '{}', '{}', now(), now()),
  ('d2000000-0000-4000-8000-0000000000d1', 'authenticated', 'authenticated', 'finance@dwp.test', '', now(), '{}', '{}', now(), now()),
  ('d3000000-0000-4000-8000-0000000000d1', 'authenticated', 'authenticated', 'marketing@dwp.test', '', now(), '{}', '{}', now(), now()),
  ('d4000000-0000-4000-8000-0000000000d1', 'authenticated', 'authenticated', 'ceo@dwp.test', '', now(), '{}', '{}', now(), now()),
  ('d5000000-0000-4000-8000-0000000000d1', 'authenticated', 'authenticated', 'guide@dwp.test', '', now(), '{}', '{}', now(), now()),
  ('d6000000-0000-4000-8000-0000000000d1', 'authenticated', 'authenticated', 'operations@dwp.test', '', now(), '{}', '{}', now(), now());
insert into public.staff_profiles (id, agency_id, full_name, email, role, status) values
  ('d1000000-0000-4000-8000-0000000000d1', 'a0000000-0000-4000-8000-0000000000d1', 'ADMIN', 'admin@dwp.test', 'ADMIN', 'ACTIVE'),
  ('d2000000-0000-4000-8000-0000000000d1', 'a0000000-0000-4000-8000-0000000000d1', 'FINANCE', 'finance@dwp.test', 'FINANCE', 'ACTIVE'),
  ('d3000000-0000-4000-8000-0000000000d1', 'a0000000-0000-4000-8000-0000000000d1', 'MARKETING', 'marketing@dwp.test', 'MARKETING', 'ACTIVE'),
  ('d4000000-0000-4000-8000-0000000000d1', 'a0000000-0000-4000-8000-0000000000d1', 'CEO', 'ceo@dwp.test', 'CEO', 'ACTIVE'),
  ('d5000000-0000-4000-8000-0000000000d1', 'a0000000-0000-4000-8000-0000000000d1', 'GUIDE', 'guide@dwp.test', 'GUIDE', 'ACTIVE'),
  ('d6000000-0000-4000-8000-0000000000d1', 'a0000000-0000-4000-8000-0000000000d1', 'OPERATIONS', 'operations@dwp.test', 'OPERATIONS', 'ACTIVE');
insert into public.departure_groups (id, agency_id, group_name, group_code, departure_date, return_date, capacity) values
  ('a2000000-0000-4000-8000-0000000000d1', 'a0000000-0000-4000-8000-0000000000d1', 'Permissions', 'DWP-A', current_date + 60, current_date + 70, 10),
  ('a2000000-0000-4000-8000-0000000000d2', 'a0000000-0000-4000-8000-0000000000d1', 'Permissions 2', 'DWP-B', current_date + 60, current_date + 70, 10);
insert into public.departure_group_pricing (departure_group_id, agency_id) values ('a2000000-0000-4000-8000-0000000000d1', 'a0000000-0000-4000-8000-0000000000d1');
insert into public.departure_group_bookings (id, departure_group_id, agency_id, booking_reference, booking_status, primary_contact_name, traveller_count) values
  ('a4000000-0000-4000-8000-0000000000d1', 'a2000000-0000-4000-8000-0000000000d1', 'a0000000-0000-4000-8000-0000000000d1', 'DWP-BK1', 'CONFIRMED', 'One', 1);

create function public.zz_dwp_rows_changed(p_sql text) returns integer language plpgsql as $$
declare n integer;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end $$;

set local role authenticated;

set local "request.jwt.claims" = '{"sub":"d4000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is(public.zz_dwp_rows_changed($$update public.departure_groups set group_name = 'Renamed' where id = 'a2000000-0000-4000-8000-0000000000d1'$$), 0, 'CEO cannot edit a group');
select is(public.zz_dwp_rows_changed($$update public.departure_group_pricing set currency = 'USD' where departure_group_id = 'a2000000-0000-4000-8000-0000000000d1'$$), 0, 'CEO cannot change prices');
select is(public.zz_dwp_rows_changed($$delete from public.departure_groups where id = 'a2000000-0000-4000-8000-0000000000d2'$$), 0, 'CEO cannot delete a group');

set local "request.jwt.claims" = '{"sub":"d5000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is(public.zz_dwp_rows_changed($$update public.departure_groups set group_name = 'Renamed' where id = 'a2000000-0000-4000-8000-0000000000d1'$$), 0, 'A guide cannot edit a group');
select is(public.zz_dwp_rows_changed($$update public.departure_group_bookings set primary_contact_name = 'Changed' where id = 'a4000000-0000-4000-8000-0000000000d1'$$), 0, 'A guide cannot edit a booking');

set local "request.jwt.claims" = '{"sub":"d3000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is(public.zz_dwp_rows_changed($$update public.departure_group_pricing set currency = 'USD' where departure_group_id = 'a2000000-0000-4000-8000-0000000000d1'$$), 0, 'Marketing cannot change prices');
select is(public.zz_dwp_rows_changed($$delete from public.departure_groups where id = 'a2000000-0000-4000-8000-0000000000d2'$$), 0, 'Marketing cannot delete a group');
select is(public.zz_dwp_rows_changed($$update public.departure_group_bookings set primary_contact_name = 'Changed' where id = 'a4000000-0000-4000-8000-0000000000d1'$$), 1, 'Marketing can still edit a booking');
select throws_ok($$update public.departure_group_bookings set amount_paid = 500 where id = 'a4000000-0000-4000-8000-0000000000d1'$$, '42501', 'Only Admin or Finance can change the amount paid on a booking.', 'Marketing cannot change what was paid');

set local "request.jwt.claims" = '{"sub":"d2000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is(public.zz_dwp_rows_changed($$update public.departure_group_bookings set amount_paid = 500 where id = 'a4000000-0000-4000-8000-0000000000d1'$$), 1, 'Finance can change what was paid');

set local "request.jwt.claims" = '{"sub":"d6000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is(public.zz_dwp_rows_changed($$update public.departure_groups set group_name = 'Renamed' where id = 'a2000000-0000-4000-8000-0000000000d1'$$), 1, 'Operations can still edit a group');
select is(public.zz_dwp_rows_changed($$update public.departure_group_pricing set currency = 'USD' where departure_group_id = 'a2000000-0000-4000-8000-0000000000d1'$$), 1, 'Operations can still change prices');

set local "request.jwt.claims" = '{"sub":"d1000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is(public.zz_dwp_rows_changed($$delete from public.departure_groups where id = 'a2000000-0000-4000-8000-0000000000d2'$$), 1, 'Admin can delete a group');

select * from finish();
rollback;
