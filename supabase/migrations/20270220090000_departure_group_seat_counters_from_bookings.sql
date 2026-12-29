-- departure_groups.booked_seats / held_seats were kept by adding and subtracting in the application and in the payment functions, each
-- working from the copy it had read. Two changes at the same moment lost one of them. Both counters are now recomputed from the group's
-- bookings, never added to:
--   * a change to a booking recomputes the group(s) it left and joined;
--   * any other write that changes a counter (the app's group row, the "held_seats - n, booked_seats + n" in the payment functions) is
--     replaced by the recomputed value, so nothing is counted twice.
-- HELD bookings are held seats; WAITLIST and CANCELLED take none; every other status is a booked seat. available_seats stays generated.
--
-- Reverse: drop the two triggers and three functions below.

create or replace function public.departure_group_seat_counts(p_group_id uuid)
returns table (booked integer, held integer)
language sql
volatile
security definer
set search_path = public
as $$
  select
    coalesce(sum(traveller_count) filter (where booking_status not in ('HELD', 'WAITLIST', 'CANCELLED')), 0)::integer,
    coalesce(sum(traveller_count) filter (where booking_status = 'HELD'), 0)::integer
  from public.departure_group_bookings
  where departure_group_id = p_group_id;
$$;

create or replace function public.keep_departure_group_seat_counters()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.booked_seats is distinct from old.booked_seats or new.held_seats is distinct from old.held_seats then
    select c.booked, c.held into new.booked_seats, new.held_seats from public.departure_group_seat_counts(new.id) c;
  end if;
  return new;
end;
$$;

create or replace function public.sync_departure_group_seats_from_bookings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_group uuid;
begin
  -- In a stable order, so two bookings moving in opposite directions cannot deadlock here.
  for v_group in
    select distinct g
      from unnest(array[
        case when tg_op <> 'INSERT' then old.departure_group_id end,
        case when tg_op <> 'DELETE' then new.departure_group_id end
      ]) g
     where g is not null
     order by g
  loop
    -- The same lock the capacity guard takes, so the sum below includes every committed booking.
    perform pg_advisory_xact_lock(hashtextextended(v_group::text, 0));
    update public.departure_groups d
       set booked_seats = c.booked, held_seats = c.held
      from public.departure_group_seat_counts(v_group) c
     where d.id = v_group
       and (d.booked_seats, d.held_seats) is distinct from (c.booked, c.held);
  end loop;
  return null;
end;
$$;

revoke all on function public.departure_group_seat_counts(uuid) from public, anon, authenticated;
revoke all on function public.keep_departure_group_seat_counters() from public, anon, authenticated;
revoke all on function public.sync_departure_group_seats_from_bookings() from public, anon, authenticated;

drop trigger if exists departure_groups_keep_seat_counters on public.departure_groups;
create trigger departure_groups_keep_seat_counters
  before update of booked_seats, held_seats on public.departure_groups
  for each row execute function public.keep_departure_group_seat_counters();

drop trigger if exists departure_booking_seat_counters on public.departure_group_bookings;
create trigger departure_booking_seat_counters
  after insert or delete or update of departure_group_id, booking_status, traveller_count on public.departure_group_bookings
  for each row execute function public.sync_departure_group_seats_from_bookings();

-- Repair counters that have already drifted. A group whose bookings exceed its capacity is left alone for a person to sort out.
update public.departure_groups d
   set booked_seats = c.booked, held_seats = c.held
  from public.departure_groups g
 cross join lateral public.departure_group_seat_counts(g.id) c
 where d.id = g.id
   and (d.booked_seats, d.held_seats) is distinct from (c.booked, c.held)
   and c.booked + c.held <= d.capacity;
