-- Alert the responsible team, once, when a support case passes its SLA.
--
-- The whole sweep is one statement: the UPDATE claims the breached cases, so overlapping runs
-- cannot notify twice, and a failure rolls the claim back with the notifications so the next
-- run retries.

alter table public.pilgrim_support_requests
  add column if not exists sla_alerted_at timestamptz;

alter table public.staff_notifications drop constraint if exists staff_notifications_kind_check;
alter table public.staff_notifications
  add constraint staff_notifications_kind_check
  check (kind in ('PROPOSAL_PENDING', 'HANDOFF_WAITING', 'HANDOFF_ESCALATED', 'WORKFLOW_CREATED',
                  'REPLY_WINDOW_CLOSING', 'SUPPORT_SLA_BREACHED'));

create or replace function public.alert_support_sla_breaches()
returns integer
language sql
security definer
set search_path = public
as $$
  with breached as (
    update public.pilgrim_support_requests
       set sla_alerted_at = now()
     where status in ('OPEN', 'IN_PROGRESS')
       and sla_due_at < now()
       and sla_alerted_at is null
    returning agency_id, departure_group_id, priority,
              coalesce(escalated_to_role, assigned_role) as team
  ),
  sent as (
    insert into public.staff_notifications (agency_id, recipient_id, kind, departure_group_id, title)
    select b.agency_id, s.id, 'SUPPORT_SLA_BREACHED', b.departure_group_id,
           -- No case title: it can hold medical detail.
           'A ' || lower(b.priority) || ' priority support case is past its SLA'
      from breached b
      join public.staff_profiles s
        on s.agency_id = b.agency_id
       and s.status = 'ACTIVE'
       and (
         (s.role = b.team and (
            s.role <> 'GUIDE' or exists (
              select 1 from public.staff_group_assignments a
               where a.staff_profile_id = s.id
                 and a.departure_group_id = b.departure_group_id
                 and a.unassigned_at is null)))
         -- Admins are always told, so a team with nobody active is never silent.
         or s.role = 'ADMIN'
       )
    returning 1
  )
  select count(*)::integer from sent;
$$;

revoke all on function public.alert_support_sla_breaches() from public, authenticated, anon;

do $$
begin
  if not exists (select 1 from cron.job where jobname = 'support-sla-alerts') then
    perform cron.schedule('support-sla-alerts', '*/5 * * * *', 'select public.alert_support_sla_breaches();');
  end if;
end $$;
