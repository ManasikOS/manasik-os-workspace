-- Manasik Copilot, Departure Operations: preview output for reviews that may not write, and the reason
-- for an automatic mode change.

-- What a Shadow review would have done. Kept apart from departure_ops_runs (telemetry) and from the
-- findings and approval tables, which a preview must never touch.
create table if not exists public.departure_ops_run_previews (
  run_id              uuid primary key references public.departure_ops_runs (id) on delete cascade,
  agency_id           uuid not null references public.agencies (id),
  departure_group_id  uuid not null references public.departure_groups (id) on delete cascade,
  mode                text not null,
  preview             jsonb not null,
  created_at          timestamptz not null default now()
);

comment on table public.departure_ops_run_previews is
  'What a Departure Operations Agent review would have written, for reviews that were not allowed to write.';

create index if not exists departure_ops_run_previews_group_idx
  on public.departure_ops_run_previews (departure_group_id, created_at desc);
create index if not exists departure_ops_run_previews_agency_idx
  on public.departure_ops_run_previews (agency_id);

alter table public.departure_ops_run_previews enable row level security;

-- Same readers as departure_ops_runs. Writes are service-role only.
drop policy if exists "staff read departure_ops_run_previews" on public.departure_ops_run_previews;
create policy "staff read departure_ops_run_previews" on public.departure_ops_run_previews
  for select to authenticated
  using (agency_id = public.current_agency_id() and public.staff_role_in('ADMIN', 'CEO'));

revoke insert, update, delete, truncate on public.departure_ops_run_previews from anon, authenticated;

alter table public.ai_settings
  add column if not exists departure_ops_mode_changed_at timestamptz,
  add column if not exists departure_ops_mode_reason text;

alter table public.departure_group_agent_state
  add column if not exists mode_changed_at timestamptz,
  add column if not exists mode_change_reason text;

-- One row per finished run of the seat-hold sweep, including runs that found nothing to release, so
-- staff can see that it is still running. The sweep spans agencies, so only the service role reads it.
create table if not exists public.seat_hold_sweep_runs (
  id                 uuid primary key default gen_random_uuid(),
  finished_at        timestamptz not null default now(),
  released_bookings  integer not null default 0,
  released_seats     integer not null default 0,
  failed_group_ids   uuid[] not null default '{}'
);

comment on table public.seat_hold_sweep_runs is
  'Run log of /api/cron/release-seat-holds. Service role only.';

create index if not exists seat_hold_sweep_runs_finished_idx
  on public.seat_hold_sweep_runs (finished_at desc);

alter table public.seat_hold_sweep_runs enable row level security;
revoke all on public.seat_hold_sweep_runs from anon, authenticated;
