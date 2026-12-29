begin;

-- Seat counters are recomputed from bookings (20270220090000). One transaction, rolled back.

create extension if not exists pgtap with schema extensions;
select plan(7);

insert into public.agencies (id, name, slug, status) values
  ('a0000000-0000-4000-8000-000000000e01', 'Seat Counter Agency', 'seat-counter-agency', 'ACTIVE');
insert into public.departure_groups (id, agency_id, group_name, group_code, departure_date, return_date, capacity) values
  ('a2000000-0000-4000-8000-000000000e01', 'a0000000-0000-4000-8000-000000000e01', 'Seats A', 'SEATS-A', current_date + 60, current_date + 70, 10),
  ('a2000000-0000-4000-8000-000000000e02', 'a0000000-0000-4000-8000-000000000e01', 'Seats B', 'SEATS-B', current_date + 60, current_date + 70, 10);
insert into public.departure_group_bookings (id, departure_group_id, agency_id, booking_reference, booking_status, primary_contact_name, traveller_count) values
  ('a4000000-0000-4000-8000-000000000e01', 'a2000000-0000-4000-8000-000000000e01', 'a0000000-0000-4000-8000-000000000e01', 'SEATS-BK1', 'HELD', 'One', 2),
  ('a4000000-0000-4000-8000-000000000e02', 'a2000000-0000-4000-8000-000000000e01', 'a0000000-0000-4000-8000-000000000e01', 'SEATS-BK2', 'CONFIRMED', 'Two', 3),
  ('a4000000-0000-4000-8000-000000000e03', 'a2000000-0000-4000-8000-000000000e01', 'a0000000-0000-4000-8000-000000000e01', 'SEATS-BK3', 'WAITLIST', 'Three', 4);

select results_eq($$select booked_seats, held_seats, available_seats from public.departure_groups where id = 'a2000000-0000-4000-8000-000000000e01'$$,
  $$values (3, 2, 5)$$, 'New bookings are counted; a waitlisted one takes no seat');

update public.departure_groups set booked_seats = 0, held_seats = 0 where id = 'a2000000-0000-4000-8000-000000000e01';
select results_eq($$select booked_seats, held_seats from public.departure_groups where id = 'a2000000-0000-4000-8000-000000000e01'$$,
  $$values (3, 2)$$, 'A stale write of the counters is replaced by the real count');

update public.departure_group_bookings set booking_status = 'CONFIRMED' where id = 'a4000000-0000-4000-8000-000000000e01';
update public.departure_groups set held_seats = greatest(held_seats - 2, 0), booked_seats = booked_seats + 2 where id = 'a2000000-0000-4000-8000-000000000e01';
select results_eq($$select booked_seats, held_seats from public.departure_groups where id = 'a2000000-0000-4000-8000-000000000e01'$$,
  $$values (5, 0)$$, 'Moving held seats to booked after the status change is not counted twice');

update public.departure_group_bookings set departure_group_id = 'a2000000-0000-4000-8000-000000000e02' where id = 'a4000000-0000-4000-8000-000000000e02';
select results_eq($$select booked_seats from public.departure_groups where id in ('a2000000-0000-4000-8000-000000000e01', 'a2000000-0000-4000-8000-000000000e02') order by id$$,
  $$values (2), (3)$$, 'A moved booking leaves one group and joins the other');

update public.departure_group_bookings set booking_status = 'CANCELLED' where id = 'a4000000-0000-4000-8000-000000000e01';
select is((select booked_seats from public.departure_groups where id = 'a2000000-0000-4000-8000-000000000e01'), 0, 'A cancelled booking frees its seats');

delete from public.departure_group_bookings where id = 'a4000000-0000-4000-8000-000000000e02';
select is((select booked_seats from public.departure_groups where id = 'a2000000-0000-4000-8000-000000000e02'), 0, 'A deleted booking frees its seats');

select ok(not has_function_privilege('authenticated', 'public.departure_group_seat_counts(uuid)', 'execute'), 'The counting function cannot be called directly');

select * from finish();
rollback;
