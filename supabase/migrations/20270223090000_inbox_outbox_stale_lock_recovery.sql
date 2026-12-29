-- Inbox send queue: rows left RUNNING by a function that was killed were never looked at again, so the message showed "Sending" for ever.
--
-- claim_outbox_messages now settles such rows first (recover_stale_outbox_messages), and the rule is that a message which may already have
-- reached the customer is NEVER sent again automatically:
--   - the provider's id is known (on the row or on the message): the send happened, only the bookkeeping was cut off. Marked sent.
--   - provider_started_at is set: the provider may have been called. Marked failed with "could not confirm", for a person to decide.
--   - otherwise nothing left the building: queued again, or failed when its attempts are used up.
-- The application sets provider_started_at just before each provider call, and that update requires its own lock, so a worker whose row was
-- recovered can no longer send it.
--
-- Apply BEFORE the application version that writes provider_started_at (without the column that version sends nothing and retries).
-- Reverse: restore claim_outbox_messages from 20260916081546, drop recover_stale_outbox_messages, drop the column and the index.

alter table public.outbox_messages add column if not exists provider_started_at timestamptz;

comment on column public.outbox_messages.provider_started_at is
  'Set just before the provider is called for the current claim; null means this claim never reached the provider.';

-- Rows running right now were claimed by code that did not keep this mark, so whether the provider was called is unknown.
update public.outbox_messages
set provider_started_at = coalesce(locked_at, now())
where status = 'RUNNING' and provider_started_at is null;

create index if not exists outbox_messages_running_idx
  on public.outbox_messages (locked_at)
  where status = 'RUNNING';

-- 15 minutes is longer than any serverless function here may run, so a live worker's row is never taken.
create or replace function public.recover_stale_outbox_messages(p_stale_after interval default interval '15 minutes')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.outbox_messages%rowtype;
  v_message_external_id text;
  v_provider_id text;
  v_error text;
  v_count integer := 0;
begin
  for v_row in
    select * from public.outbox_messages o
    where o.status = 'RUNNING' and (o.locked_at is null or o.locked_at < now() - p_stale_after)
    order by o.locked_at
    limit 100
    for update skip locked
  loop
    v_count := v_count + 1;
    select m.external_message_id into v_message_external_id
    from public.conversation_messages m
    where m.id = v_row.message_id and m.agency_id = v_row.agency_id;
    v_provider_id := coalesce(v_row.provider_message_id, v_message_external_id);

    if v_provider_id is not null then
      update public.conversation_messages m
      set delivery_status = case when m.delivery_status in ('DELIVERED', 'READ') then m.delivery_status else 'SENT' end,
          external_message_id = case
            when m.external_message_id is not null then m.external_message_id
            -- The provider's echo may already be stored under this id, and an id belongs to one message only.
            when exists (
              select 1 from public.conversation_messages other
              where other.agency_id = m.agency_id and other.external_message_id = v_provider_id
            ) then null
            else v_provider_id
          end
      where m.id = v_row.message_id and m.agency_id = v_row.agency_id
        and m.delivery_status is distinct from 'FAILED';
      update public.outbox_messages
      set status = 'SENT', provider_message_id = v_provider_id, locked_at = null, locked_by = null
      where id = v_row.id;
      continue;
    end if;

    if v_row.provider_started_at is null and v_row.attempts < v_row.max_attempts then
      update public.outbox_messages
      set status = 'QUEUED', run_after = now(), locked_at = null, locked_by = null
      where id = v_row.id;
      continue;
    end if;

    v_error := case
      when v_row.provider_started_at is not null
        then 'We could not confirm whether this message was sent. Check with the customer before sending it again.'
      else 'The send was interrupted too many times, so this message was not sent.'
    end;
    update public.outbox_messages
    set status = 'DEAD', last_error = v_error, locked_at = null, locked_by = null
    where id = v_row.id;
    update public.conversation_messages m
    set delivery_status = 'FAILED', delivery_error = v_error
    where m.id = v_row.message_id and m.agency_id = v_row.agency_id
      and m.delivery_status = 'PENDING';
  end loop;
  return v_count;
end;
$$;

revoke all on function public.recover_stale_outbox_messages(interval) from public, anon, authenticated;
grant execute on function public.recover_stale_outbox_messages(interval) to service_role;

create or replace function public.claim_outbox_messages(p_worker_id text, p_limit integer)
returns setof public.outbox_messages
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.recover_stale_outbox_messages();
  return query
    update public.outbox_messages o
    set status = 'RUNNING', locked_at = now(), locked_by = p_worker_id, attempts = o.attempts + 1, provider_started_at = null
    where o.id in (
      select q.id from public.outbox_messages q
      where q.status = 'QUEUED' and q.run_after <= now()
      order by q.run_after, q.created_at
      limit greatest(1, least(p_limit, 50))
      for update skip locked
    )
    returning o.*;
end;
$$;

revoke all on function public.claim_outbox_messages(text, integer) from public, anon, authenticated;
grant execute on function public.claim_outbox_messages(text, integer) to service_role;
