-- Keeps invoice status, credit notes, bank matches and the finance report facts in step with the ledger.
--
-- Why:
--   * An invoice was marked PAID when its instalment was settled, but never went back to ISSUED when that payment was reversed. An invoice for the
--     whole booking was only checked on the day it was issued, so it stayed ISSUED after the balance was paid.
--   * A credit note could be raised against a draft, and again and again for the full amount of the same invoice.
--   * One payment could be matched to two bank lines.
--   * `report_payment_facts` left refunds out, so collections were too high. `report_milestone_facts` counted cancelled bookings as money still owed.
-- Existing rows are not changed.

-- 1. Invoices for one instalment.
create or replace function public.sync_invoice_status_for_milestone()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.paid_amount >= new.amount then
    update public.invoices set status = 'PAID' where milestone_id = new.id and status in ('ISSUED', 'OVERDUE');
  elsif new.paid_amount < old.paid_amount and not new.waived then
    update public.invoices set status = 'ISSUED' where milestone_id = new.id and status = 'PAID';
  end if;
  return null;
end;
$$;

-- 2. Invoices for a whole booking. A cancelled booking owes nothing without having been paid, so it never settles an invoice.
create or replace function public.sync_invoice_status_for_booking()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.booking_status = 'CANCELLED' then return null; end if;
  if new.outstanding_balance <= 0 and new.amount_paid > old.amount_paid then
    update public.invoices set status = 'PAID'
     where booking_id = new.id and milestone_id is null and credit_note_of is null and invoice_type <> 'REFUND_CREDIT_NOTE' and status in ('ISSUED', 'OVERDUE');
  elsif new.outstanding_balance > 0 and new.amount_paid < old.amount_paid then
    update public.invoices set status = 'ISSUED'
     where booking_id = new.id and milestone_id is null and credit_note_of is null and invoice_type <> 'REFUND_CREDIT_NOTE' and status = 'PAID';
  end if;
  return null;
end;
$$;
drop trigger if exists bookings_sync_invoice_status on public.departure_group_bookings;
create trigger bookings_sync_invoice_status
  after update of amount_paid on public.departure_group_bookings
  for each row when (new.amount_paid is distinct from old.amount_paid)
  execute function public.sync_invoice_status_for_booking();

-- 3. Credit notes: only for an issued invoice, and never for more than its total.
create or replace function public.enforce_credit_note_limit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_original public.invoices%rowtype;
  v_credited numeric;
begin
  select * into v_original from public.invoices where id = new.credit_note_of for update;
  if not found then raise exception 'The original invoice was not found.' using errcode = '23514'; end if;
  if v_original.status in ('DRAFT', 'VOID') or v_original.credit_note_of is not null then
    raise exception 'Only an issued invoice can be credited.' using errcode = '23514';
  end if;
  select coalesce(sum(i.amount), 0) into v_credited from public.invoices i where i.credit_note_of = v_original.id and i.status <> 'VOID';
  if v_credited + new.amount > v_original.amount then
    raise exception 'This invoice has already been credited in full.' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists invoices_credit_note_limit on public.invoices;
create trigger invoices_credit_note_limit
  before insert on public.invoices
  for each row when (new.credit_note_of is not null)
  execute function public.enforce_credit_note_limit();

-- 4. Bank matches: one payment belongs to one bank line, in the same currency. Shared by the match header and its split lines.
create or replace function public.enforce_reconciliation_target()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row jsonb := to_jsonb(new);
  v_type text := coalesce(v_row ->> 'target_type', v_row ->> 'matched_type');
  v_target uuid := coalesce(v_row ->> 'target_id', v_row ->> 'matched_id')::uuid;
  v_match uuid := coalesce(v_row ->> 'match_id', v_row ->> 'id')::uuid;
  v_bank_line uuid;
  v_bank_currency text;
  v_target_currency text;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reconciliation:' || v_type || ':' || v_target::text, 0));
  if exists (select 1 from public.reconciliation_matches m where m.matched_type = v_type and m.matched_id = v_target and m.id <> v_match)
     or exists (select 1 from public.reconciliation_match_lines l
                 where l.target_type = v_type and l.target_id = v_target and (l.match_id <> v_match or tg_table_name = 'reconciliation_match_lines')) then
    raise exception 'That payment is already matched to a bank line.' using errcode = '23514';
  end if;

  if tg_table_name = 'reconciliation_matches' then
    v_bank_line := (v_row ->> 'bank_transaction_id')::uuid;
  else
    select m.bank_transaction_id into v_bank_line from public.reconciliation_matches m where m.id = v_match;
  end if;
  select t.currency into v_bank_currency from public.bank_transactions t where t.id = v_bank_line;
  if v_type = 'PAYMENT' then
    select p.currency into v_target_currency from public.payments p where p.id = v_target;
  else
    select p.currency into v_target_currency from public.supplier_payments p where p.id = v_target;
  end if;
  if v_target_currency is null then raise exception 'That payment no longer exists.' using errcode = '23514'; end if;
  if v_target_currency is distinct from v_bank_currency then
    raise exception 'The payment and the bank line are in different currencies.' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists reconciliation_matches_target_guard on public.reconciliation_matches;
create trigger reconciliation_matches_target_guard
  before insert on public.reconciliation_matches
  for each row execute function public.enforce_reconciliation_target();
drop trigger if exists reconciliation_match_lines_target_guard on public.reconciliation_match_lines;
create trigger reconciliation_match_lines_target_guard
  before insert on public.reconciliation_match_lines
  for each row execute function public.enforce_reconciliation_target();

revoke all on function public.sync_invoice_status_for_milestone() from public, anon, authenticated;
revoke all on function public.sync_invoice_status_for_booking() from public, anon, authenticated;
revoke all on function public.enforce_credit_note_limit() from public, anon, authenticated;
revoke all on function public.enforce_reconciliation_target() from public, anon, authenticated;

-- 5. Report facts. Same columns as before.
create or replace view public.report_payment_facts
  with (security_invoker = true) as
select
  p.id                as payment_id,
  p.payment_reference,
  p.amount,
  p.currency,
  p.paid_at,
  p.method,
  p.status,
  p.reverses_payment_id,
  b.id                as booking_id,
  b.booking_reference,
  g.id                as departure_group_id,
  g.group_name,
  g.group_code,
  g.branch,
  g.journey_type,
  g.package_template_id,
  s.package_name_snapshot        as package_name,
  coalesce(b.finance_owner_name, g.finance_owner_name) as finance_owner_name
from public.payments p
join public.departure_group_bookings b on b.id = p.booking_id
join public.departure_groups g on g.id = p.departure_group_id
left join public.departure_group_package_snapshots s on s.departure_group_id = g.id
where p.status = 'COMPLETED' or (p.status = 'REFUNDED' and p.amount < 0);

create or replace view public.report_milestone_facts
  with (security_invoker = true) as
select
  m.id                as milestone_id,
  m.booking_id,
  m.label,
  m.milestone_type,
  m.amount,
  m.paid_amount,
  greatest(m.amount - m.paid_amount, 0)  as outstanding_amount,
  m.due_at,
  m.waived,
  b.booking_reference,
  g.id                as departure_group_id,
  g.group_name,
  g.branch,
  coalesce(b.finance_owner_name, g.finance_owner_name) as finance_owner_name
from public.booking_payment_milestones m
join public.departure_group_bookings b on b.id = m.booking_id
join public.departure_groups g on g.id = m.departure_group_id
where not m.waived and m.paid_amount < m.amount and b.booking_status <> 'CANCELLED';

comment on view public.report_payment_facts is
  'One row per completed payment, plus refunds paid out as negative rows. paid_at is the period column for every collections report.';
comment on view public.report_milestone_facts is
  'Unsettled instalments of bookings that are not cancelled, for the Receivables Aging report.';
