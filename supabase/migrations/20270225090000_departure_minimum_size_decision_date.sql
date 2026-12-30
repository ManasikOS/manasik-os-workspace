alter table public.departure_groups
  add column if not exists minimum_size_decision_date date;

alter table public.departure_groups
  add constraint departure_groups_minimum_size_decision_before_departure
  check (minimum_size_decision_date < departure_date);

comment on column public.departure_groups.minimum_size_decision_date is
  'Optional local decision date for evaluating the minimum confirmed group size.';
