-- Schedule payment reminder drafting (app/api/cron/payment-reminders/route.ts). `generatePaymentReminders` existed but nothing
-- called it, so no reminder was ever created. The job only writes DRAFT rows; sending stays a staff approval in Finance.
--
-- Order of release matters: DEPLOY the route first, then apply this migration, or the job answers 404 until the deploy lands.
--
-- invoke_cron_route: the body and behaviour are unchanged from 20261229090000; the only change is one more allowed path. The job
-- is created only when it does not exist; an existing job is never touched. No table, column or index changes.
--
-- Rollback: select cron.unschedule('payment-reminders');
--   then re-apply the invoke_cron_route body from 20261229090000_cron_inbox_health.sql (fourteen paths).

create or replace function public.invoke_cron_route(p_path text)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_base_url text;
  v_secret text;
  v_request_id bigint;
begin
  if p_path not in (
    '/api/cron/agent-jobs',
    '/api/cron/whatsapp-health',
    '/api/cron/whatsapp-billing-sync',
    '/api/cron/departure-ops-jobs',
    '/api/cron/release-seat-holds',
    '/api/cron/lead-followups',
    '/api/cron/ai-usage-rollup',
    '/api/cron/inbox-lanes',
    '/api/cron/inbox-email-poll',
    '/api/cron/inbox-sla',
    '/api/cron/inbox-retention',
    '/api/cron/finance-ops-sweep',
    '/api/cron/reply-window-sweep',
    '/api/cron/inbox-health',
    '/api/cron/payment-reminders'
  ) then
    raise exception 'invoke_cron_route: % is not a recognised cron path', p_path;
  end if;

  select ds.decrypted_secret into v_base_url
    from vault.decrypted_secrets ds join vault.secrets s on s.id = ds.id
    where s.name = 'cron_http_base_url';
  select ds.decrypted_secret into v_secret
    from vault.decrypted_secrets ds join vault.secrets s on s.id = ds.id
    where s.name = 'cron_http_secret';

  if v_base_url is null or v_secret is null then
    raise warning 'invoke_cron_route(%): cron_http_base_url/cron_http_secret not configured — call public.set_cron_http_config() first', p_path;
    return null;
  end if;

  select net.http_get(
    url := v_base_url || p_path,
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 55000
  ) into v_request_id;

  -- Monitoring must never stop a job: if recording fails, the call has already been made and the job still succeeds.
  begin
    insert into public.cron_route_calls (request_id, path) values (v_request_id, p_path) on conflict do nothing;
  exception when others then
    raise warning 'invoke_cron_route(%): could not record the call: %', p_path, sqlerrm;
  end;

  return v_request_id;
end;
$$;

revoke all on function public.invoke_cron_route(text) from public, authenticated, anon;

do $$
begin
  if not exists (select 1 from cron.job where jobname = 'payment-reminders') then
    perform cron.schedule(
      'payment-reminders',
      '0 */6 * * *',
      format('select public.invoke_cron_route(%L);', '/api/cron/payment-reminders')
    );
  end if;
end $$;
