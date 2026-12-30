begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into public.agencies (id, name, slug, status)
values ('a0000000-0000-4000-8000-000000000f25', 'Forecast Fixture Agency', 'forecast-fixture-agency', 'ACTIVE');

insert into public.departure_groups (id, agency_id, group_name, group_code, departure_date, return_date, capacity)
values ('a2000000-0000-4000-8000-000000000f25', 'a0000000-0000-4000-8000-000000000f25',
  'Forecast Fixture', 'FORECAST-FIXTURE', '2027-10-15', '2027-10-25', 20);

select is(
  (select minimum_size_decision_date from public.departure_groups where id = 'a2000000-0000-4000-8000-000000000f25'),
  null::date,
  'Groups can be created without a decision date'
);

select lives_ok(
  $$update public.departure_groups set minimum_size_decision_date = '2027-10-01'
    where id = 'a2000000-0000-4000-8000-000000000f25'$$,
  'A decision date before departure can be saved'
);

select throws_ok(
  $$update public.departure_groups set minimum_size_decision_date = departure_date
    where id = 'a2000000-0000-4000-8000-000000000f25'$$,
  '23514', null,
  'The cutoff at the end of departure day is rejected'
);

select throws_ok(
  $$update public.departure_groups set departure_date = '2027-09-30'
    where id = 'a2000000-0000-4000-8000-000000000f25'$$,
  '23514', null,
  'Moving a departure earlier cannot leave an invalid decision date'
);

select lives_ok(
  $$update public.departure_groups set departure_date = '2027-09-30', minimum_size_decision_date = null
    where id = 'a2000000-0000-4000-8000-000000000f25'$$,
  'A stale decision date can be cleared when moving the departure'
);

select * from finish();
rollback;
