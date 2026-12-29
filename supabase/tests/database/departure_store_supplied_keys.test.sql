begin;

-- Booking creation and the first payment on a held booking (20270217090000). The payloads leave out the columns the app leaves out, and rows of
-- one payload carry different keys. Booking changes run as a signed-in
-- Operations user and the payment as a Finance user, so row-level security applies as it does in the app.
-- One transaction, rolled back. Expect zero rows from finish() when every assertion passes.

create extension if not exists pgtap with schema extensions;
select plan(29);

insert into public.agencies (id, name, slug, status) values
  ('a0000000-0000-4000-8000-000000000d01', 'Atomic Store Agency', 'atomic-store-agency', 'ACTIVE'),
  ('b0000000-0000-4000-8000-000000000d02', 'Atomic Store Other', 'atomic-store-other', 'ACTIVE');
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('a1000000-0000-4000-8000-000000000d01', 'authenticated', 'authenticated', 'ops@atomicstore.test', '', now(), '{}', '{}', now(), now()),
  ('a1000000-0000-4000-8000-000000000d02', 'authenticated', 'authenticated', 'finance@atomicstore.test', '', now(), '{}', '{}', now(), now()),
  ('a1000000-0000-4000-8000-000000000d03', 'authenticated', 'authenticated', 'sales@atomicstore.test', '', now(), '{}', '{}', now(), now());
insert into public.staff_profiles (id, agency_id, full_name, email, role, status) values
  ('a1000000-0000-4000-8000-000000000d01', 'a0000000-0000-4000-8000-000000000d01', 'Ops', 'ops@atomicstore.test', 'OPERATIONS', 'ACTIVE'),
  ('a1000000-0000-4000-8000-000000000d02', 'a0000000-0000-4000-8000-000000000d01', 'Finance', 'finance@atomicstore.test', 'FINANCE', 'ACTIVE'),
  ('a1000000-0000-4000-8000-000000000d03', 'a0000000-0000-4000-8000-000000000d01', 'Sales', 'sales@atomicstore.test', 'MARKETING', 'ACTIVE');
insert into public.departure_groups (id, agency_id, group_name, group_code, departure_date, return_date, capacity, held_seats, booked_seats) values
  ('a2000000-0000-4000-8000-000000000d01', 'a0000000-0000-4000-8000-000000000d01', 'Atomic Group', 'ATOMIC-1', current_date + 60, current_date + 70, 10, 2, 0);
insert into public.pilgrims (id, agency_id, reference, full_name) values
  ('a3000000-0000-4000-8000-000000000d01', 'a0000000-0000-4000-8000-000000000d01', 'PLG-D1', 'Pilgrim One'),
  ('a3000000-0000-4000-8000-000000000d02', 'a0000000-0000-4000-8000-000000000d01', 'PLG-D2', 'Pilgrim Two');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"a1000000-0000-4000-8000-000000000d01","role":"authenticated"}';

-- Creating a booking -----------------------------------------------------------------------------------------------------------------
select lives_ok($$
  select public.apply_departure_store_changes_atomic(
    '{
      "departure_group_bookings": [{"id":"a4000000-0000-4000-8000-000000000d01","departure_group_id":"a2000000-0000-4000-8000-000000000d01","agency_id":"a0000000-0000-4000-8000-000000000d01",
        "booking_reference":"BK-D1","booking_status":"HELD","primary_contact_name":"Pilgrim One","traveller_count":2,"total_booking_value":1000,"outstanding_balance":1000,"payer_name":"Uncle"}],
      "departure_group_pilgrims": [
        {"id":"a5000000-0000-4000-8000-000000000d01","departure_group_id":"a2000000-0000-4000-8000-000000000d01","booking_id":"a4000000-0000-4000-8000-000000000d01","pilgrim_id":"a3000000-0000-4000-8000-000000000d01","full_name_snapshot":"Pilgrim One","documents_required":4},
        {"id":"a5000000-0000-4000-8000-000000000d02","departure_group_id":"a2000000-0000-4000-8000-000000000d01","booking_id":"a4000000-0000-4000-8000-000000000d01","pilgrim_id":"a3000000-0000-4000-8000-000000000d02","full_name_snapshot":"Pilgrim Two","relationship_to_primary":"SPOUSE"}],
      "departure_group_activity_logs": [{"id":"a6000000-0000-4000-8000-000000000d01","departure_group_id":"a2000000-0000-4000-8000-000000000d01","message":"Booking created"}]
    }'::jsonb, '{}'::jsonb, 'a0000000-0000-4000-8000-000000000d01', array['a4000000-0000-4000-8000-000000000d01']::uuid[])
$$, 'A booking is created from a payload that leaves out database-managed columns');
select results_eq($$select row_version::int, attribution_type, currency from public.departure_group_bookings where id = 'a4000000-0000-4000-8000-000000000d01'$$,
  $$values (1, 'UNKNOWN'::text, 'LKR'::text)$$, 'Columns the app did not send take their database defaults');
select results_eq($$select relationship_to_primary, documents_required::int, journey_status from public.departure_group_pilgrims where booking_id = 'a4000000-0000-4000-8000-000000000d01' order by id$$,
  $$values ('SELF'::text, 4, 'PENDING_DETAILS'::text), ('SPOUSE'::text, 0, 'PENDING_DETAILS'::text)$$, 'Rows with different keys each get their own values and the defaults for the rest');
select results_eq($$select count(*)::int from public.departure_group_pilgrims where agency_id = 'a0000000-0000-4000-8000-000000000d01' and booking_id = 'a4000000-0000-4000-8000-000000000d01'$$,
  array[2], 'Rows sent without an agency belong to the agency of the call');
select results_eq($$select count(*)::int, sum(amount)::int from public.booking_payment_milestones where booking_id = 'a4000000-0000-4000-8000-000000000d01'$$,
  $$values (1, 1000)$$, 'The payment schedule is seeded for the new booking');
select is((select count(*)::int from public.departure_group_activity_logs where id = 'a6000000-0000-4000-8000-000000000d01'), 1, 'The activity row is written although staff may not update that table');

-- Updating ---------------------------------------------------------------------------------------------------------------------------
select lives_ok($$
  select public.apply_departure_store_changes_atomic(
    '{"departure_group_pilgrims": [
        {"id":"a5000000-0000-4000-8000-000000000d01","documents_completed":3},
        {"id":"a5000000-0000-4000-8000-000000000d02","relationship_to_primary":"CHILD"}],
      "departure_group_bookings": [{"id":"a4000000-0000-4000-8000-000000000d01","primary_contact_name":"Renamed"}]}'::jsonb,
    '{}'::jsonb, 'a0000000-0000-4000-8000-000000000d01')
$$, 'An update may send only the changed columns');
select results_eq($$select primary_contact_name, payer_name, booking_reference, row_version::int from public.departure_group_bookings where id = 'a4000000-0000-4000-8000-000000000d01'$$,
  $$values ('Renamed'::text, 'Uncle'::text, 'BK-D1'::text, 2)$$, 'An update never blanks a column it did not send');
select results_eq($$select relationship_to_primary, documents_completed::int, documents_required::int, full_name_snapshot from public.departure_group_pilgrims where booking_id = 'a4000000-0000-4000-8000-000000000d01' order by id$$,
  $$values ('SELF'::text, 3, 4, 'Pilgrim One'::text), ('CHILD'::text, 0, 0, 'Pilgrim Two'::text)$$, 'A key sent for one row does not touch the same column of another row');
select lives_ok($$select public.apply_departure_store_changes_atomic('{"departure_group_bookings":[{"id":"a4000000-0000-4000-8000-000000000d01","payer_name":null}]}'::jsonb, '{}'::jsonb, 'a0000000-0000-4000-8000-000000000d01')$$, 'An explicit null is accepted');
select is((select payer_name from public.departure_group_bookings where id = 'a4000000-0000-4000-8000-000000000d01'), null, 'An explicit null clears the column');

-- The version guard, the agency guard and deletes ------------------------------------------------------------------------------------
select throws_ok($$select public.apply_departure_store_changes_atomic_v2('{"departure_group_bookings":[{"id":"a4000000-0000-4000-8000-000000000d01","primary_contact_name":"Stale"}]}'::jsonb, '{}'::jsonb,
  'a0000000-0000-4000-8000-000000000d01', '{}', '{"a4000000-0000-4000-8000-000000000d01":1}'::jsonb)$$, '40001', null, 'The version-aware function still refuses a stale booking');
select throws_ok($$select public.apply_departure_store_changes_atomic('{"departure_group_bookings":[{"id":"a4000000-0000-4000-8000-000000000d01","agency_id":"b0000000-0000-4000-8000-000000000d02"}]}'::jsonb, '{}'::jsonb,
  'a0000000-0000-4000-8000-000000000d01')$$, '42501', null, 'A row naming another agency is refused');
select throws_ok($$select public.apply_departure_store_changes_atomic('{}'::jsonb, '{}'::jsonb, 'b0000000-0000-4000-8000-000000000d02')$$, '42501', null, 'A call for another agency is refused');
select lives_ok($$select public.apply_departure_store_changes_atomic('{"departure_group_tasks":[{"id":"a7000000-0000-4000-8000-000000000d01","departure_group_id":"a2000000-0000-4000-8000-000000000d01","title":"Call hotel","due_at":"2027-03-01T00:00:00Z"}]}'::jsonb, '{}'::jsonb,
  'a0000000-0000-4000-8000-000000000d01')$$, 'A task is added');
select lives_ok($$select public.apply_departure_store_changes_atomic('{}'::jsonb, '{"departure_group_tasks":["a7000000-0000-4000-8000-000000000d01"]}'::jsonb, 'a0000000-0000-4000-8000-000000000d01')$$, 'A delete is accepted');
select is((select count(*)::int from public.departure_group_tasks where id = 'a7000000-0000-4000-8000-000000000d01'), 0, 'and the row is really gone');

-- A sales booking seeds the schedule, but cannot claim money -------------------------------------------------------------------------
set local "request.jwt.claims" = '{"sub":"a1000000-0000-4000-8000-000000000d03","role":"authenticated"}';
select lives_ok($$
  select public.apply_departure_store_changes_atomic('{"departure_group_bookings":[{"id":"a4000000-0000-4000-8000-000000000d02","departure_group_id":"a2000000-0000-4000-8000-000000000d01",
    "booking_reference":"BK-D2","booking_status":"DEPOSIT_PENDING","primary_contact_name":"Sales Lead","traveller_count":1,"total_booking_value":500,"outstanding_balance":500}],
    "departure_groups":[{"id":"a2000000-0000-4000-8000-000000000d01","booked_seats":1}],
    "departure_group_pilgrims":[{"id":"a5000000-0000-4000-8000-000000000d03","departure_group_id":"a2000000-0000-4000-8000-000000000d01","booking_id":"a4000000-0000-4000-8000-000000000d02","pilgrim_id":"a3000000-0000-4000-8000-000000000d01","full_name_snapshot":"Sales Lead"}],
    "departure_group_pilgrim_documents":[{"id":"a8000000-0000-4000-8000-000000000d01","departure_group_id":"a2000000-0000-4000-8000-000000000d01","pilgrim_id":"a5000000-0000-4000-8000-000000000d03","requirement_id":"passport","name":"Passport"}]}'::jsonb,
    '{}'::jsonb, 'a0000000-0000-4000-8000-000000000d01', array['a4000000-0000-4000-8000-000000000d02']::uuid[])
$$, 'Marketing can create a booking');
select throws_ok($$
  select public.apply_departure_store_changes_atomic('{"departure_group_bookings":[{"id":"a4000000-0000-4000-8000-000000000d03","departure_group_id":"a2000000-0000-4000-8000-000000000d01",
    "booking_reference":"BK-D3","booking_status":"DEPOSIT_PENDING","primary_contact_name":"Sales Lead","traveller_count":1,"total_booking_value":500,"amount_paid":100,"outstanding_balance":400}]}'::jsonb,
    '{}'::jsonb, 'a0000000-0000-4000-8000-000000000d01', array['a4000000-0000-4000-8000-000000000d03']::uuid[])
$$, '42501', null, 'but not one that records money received');
reset role;
select is((select count(*)::int from public.booking_payment_milestones where booking_id = 'a4000000-0000-4000-8000-000000000d02'), 1, 'and its payment schedule exists');
select is((select status from public.departure_group_pilgrim_documents where id = 'a8000000-0000-4000-8000-000000000d01'), 'NOT_SUBMITTED', 'with an empty document row');
set local role authenticated;
select throws_ok($$insert into public.departure_group_pilgrim_documents (departure_group_id, pilgrim_id, requirement_id, status) values
  ('a2000000-0000-4000-8000-000000000d01', 'a5000000-0000-4000-8000-000000000d03', 'visa', 'VERIFIED')$$, '42501', null, 'Marketing cannot insert a document as verified');

-- The first payment on a held booking ------------------------------------------------------------------------------------------------
set local "request.jwt.claims" = '{"sub":"a1000000-0000-4000-8000-000000000d02","role":"authenticated"}';
select lives_ok($$
  select public.record_departure_booking_payment_atomic('a4000000-0000-4000-8000-000000000d01', 'a2000000-0000-4000-8000-000000000d01', 400, 'LKR', 'CASH', 'PAY-D1', null, null, now(), null, '[]'::jsonb,
    'a1000000-0000-4000-8000-000000000d02', 'Finance')
$$, 'A payment on a held booking is recorded');
select results_eq($$select held_seats::int, booked_seats::int, available_seats::int from public.departure_groups where id = 'a2000000-0000-4000-8000-000000000d01'$$,
  $$values (0, 3, 7)$$, 'The held seats become booked seats beside the deposit-pending one, and the free seats follow');
select results_eq($$select booking_status, amount_paid::int, outstanding_balance::int from public.departure_group_bookings where id = 'a4000000-0000-4000-8000-000000000d01'$$,
  $$values ('CONFIRMED'::text, 400, 600)$$, 'The booking is confirmed with the right balance');
select throws_ok($$
  select public.record_departure_booking_payment_atomic('a4000000-0000-4000-8000-000000000d01', 'a2000000-0000-4000-8000-000000000d01', 601, 'LKR', 'CASH', 'PAY-D2', null, null, now(), null, '[]'::jsonb,
    'a1000000-0000-4000-8000-000000000d02', 'Finance')
$$, '23514', null, 'A payment above the balance is still refused');

reset role;
select ok(not has_function_privilege('anon', 'public.apply_departure_store_changes_atomic(jsonb,jsonb,uuid,uuid[])', 'execute'), 'Anonymous callers cannot run the store function');
select ok(not has_function_privilege('anon', 'public.apply_departure_store_changes_atomic_v2(jsonb,jsonb,uuid,uuid[],jsonb)', 'execute'), 'nor the version-aware one');
select ok(not has_function_privilege('anon', 'public.record_departure_booking_payment_atomic(uuid,uuid,numeric,text,text,text,text,text,timestamptz,text,jsonb,uuid,text)', 'execute'), 'nor the payment function');

select * from finish();
rollback;
