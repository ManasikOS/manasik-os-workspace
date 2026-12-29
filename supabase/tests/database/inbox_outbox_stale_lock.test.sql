begin;

-- Rows left RUNNING by a killed function (20270223090000_inbox_outbox_stale_lock_recovery.sql). One transaction, rolled back.
-- The rule under test: a message that may already have reached the customer is never queued again.

create extension if not exists pgtap with schema extensions;
select plan(14);

insert into public.agencies (id, name, slug, status) values ('10000000-0000-4000-8000-0000000000f1', 'Stale Lock Agency', 'stale-lock-agency', 'ACTIVE');
insert into public.channel_connections (id, agency_id, provider, provider_account_id, display_name, status)
  values ('20000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-0000000000f1', 'WHATSAPP', 'sim-stale-lock', 'Stale lock (simulated)', 'CONNECTED');
insert into public.conversations (id, agency_id, connection_id, channel, external_conversation_id, contact_name, state, handling_mode, lifecycle_status, last_activity_at)
  values ('30000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-0000000000f1', '20000000-0000-4000-8000-0000000000f1', 'WHATSAPP', '447700900911', 'Stale', 'HUMAN_ACTIVE', 'HUMAN_ACTIVE', 'OPEN', now());

-- 1 never reached the provider, 2 may have, 3 did (id on the row), 4 did (id on the message), 5 out of attempts, 6 is held by a live worker, 7 did, but the echo owns its id.
insert into public.conversation_messages (id, agency_id, conversation_id, role, actor_kind, content, message_type, delivery_status, direction, external_message_id)
select ('40000000-0000-4000-8000-0000000000f' || n)::uuid, '10000000-0000-4000-8000-0000000000f1', '30000000-0000-4000-8000-0000000000f1', 'staff', 'STAFF', 'Message ' || n, 'TEXT', 'PENDING', 'OUTBOUND',
  case when n = 4 then 'wamid.stale.4' when n = 8 then 'wamid.stale.7' end
from generate_series(1, 8) n;
insert into public.outbox_messages (id, agency_id, connection_id, conversation_id, message_id, idempotency_key, status, attempts, max_attempts, locked_by, locked_at, provider_started_at, provider_message_id)
select ('50000000-0000-4000-8000-0000000000f' || n)::uuid, '10000000-0000-4000-8000-0000000000f1', '20000000-0000-4000-8000-0000000000f1', '30000000-0000-4000-8000-0000000000f1',
  ('40000000-0000-4000-8000-0000000000f' || n)::uuid, gen_random_uuid(), 'RUNNING', case when n = 5 then 5 else 1 end, 5, 'dead-worker',
  case when n = 6 then now() - interval '2 minutes' else now() - interval '1 hour' end,
  case when n in (2, 3, 4, 6, 7) then now() - interval '1 hour' end,
  case when n = 3 then 'wamid.stale.3' when n = 7 then 'wamid.stale.7' end
from generate_series(1, 7) n;

create temporary table claimed on commit drop as select * from public.claim_outbox_messages('live-worker', 10);

select is((select array_agg(id order by id) from claimed), array['50000000-0000-4000-8000-0000000000f1'::uuid], 'Only the row that never reached the provider is claimed again');
select is((select attempts from claimed), 2, 'and it keeps counting its attempts');
select is((select provider_started_at from claimed), null, 'with a fresh "not started" mark');
select is((select status from public.outbox_messages where id = '50000000-0000-4000-8000-0000000000f2'), 'DEAD', 'A row whose provider call had started is given up on');
select is((select delivery_status from public.conversation_messages where id = '40000000-0000-4000-8000-0000000000f2'), 'FAILED', 'and its message is failed for a person');
select matches((select delivery_error from public.conversation_messages where id = '40000000-0000-4000-8000-0000000000f2'), 'could not confirm', 'saying that the result is unknown');
select is((select status from public.outbox_messages where id = '50000000-0000-4000-8000-0000000000f3'), 'SENT', 'A row holding the provider id is settled as sent');
select is((select external_message_id || ' ' || delivery_status from public.conversation_messages where id = '40000000-0000-4000-8000-0000000000f3'), 'wamid.stale.3 SENT', 'and its message gets the id');
select is((select status from public.outbox_messages where id = '50000000-0000-4000-8000-0000000000f4'), 'SENT', 'So is a row whose message already holds the id');
select is((select delivery_error from public.conversation_messages where id = '40000000-0000-4000-8000-0000000000f5'), 'The send was interrupted too many times, so this message was not sent.', 'An unsent row out of attempts fails its message');
select is((select status || ' ' || locked_by from public.outbox_messages where id = '50000000-0000-4000-8000-0000000000f6'), 'RUNNING dead-worker', 'A recent claim is left alone');
select is((select coalesce(external_message_id, 'none') || ' ' || delivery_status from public.conversation_messages where id = '40000000-0000-4000-8000-0000000000f7'), 'none SENT', 'An id the echo already holds does not stop the message being marked sent');
select ok(not has_function_privilege('authenticated', 'public.recover_stale_outbox_messages(interval)', 'execute'), 'Signed-in users cannot run the recovery');
select ok(has_function_privilege('service_role', 'public.claim_outbox_messages(text, integer)', 'execute'), 'The server can still claim');

select * from finish();
rollback;
