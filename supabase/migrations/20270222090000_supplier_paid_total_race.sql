-- Keeps supplier_commitments.amount_paid correct when two payments or refunds are recorded on one commitment at the same moment.
--
-- The trigger from 20260817090000 updated the commitment with a subquery over supplier_payments. When a second transaction waited for the first one's
-- row lock, that subquery still used the snapshot taken before the wait, so the first payment or refund was missing from the total. Two refunds that
-- together exceeded what had been paid could therefore both succeed, and two payments could leave the total short.
--
-- Locking the commitment first and adding up in a separate statement gives the sum a snapshot taken after the wait. The existing
-- `check (amount_paid >= 0)` then refuses a refund larger than what is left (error 23514, which the app explains).
--
-- NO KEY UPDATE rather than UPDATE: each inserted payment already holds a KEY SHARE lock on its commitment through the foreign key, and FOR UPDATE
-- would make two concurrent inserts deadlock on it.
--
-- Safe to run again: it only replaces the function; the trigger keeps pointing at it. It still runs with the caller's rights, as before.

create or replace function public.sync_supplier_commitment_amount_paid()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  affected_commitment uuid := coalesce(new.commitment_id, old.commitment_id);
begin
  perform 1 from public.supplier_commitments where id = affected_commitment for no key update;

  update public.supplier_commitments
    set amount_paid = coalesce((
      select sum(amount) from public.supplier_payments where commitment_id = affected_commitment
    ), 0)
    where id = affected_commitment;
  return null;
end;
$$;

-- Only the trigger calls it, and a trigger needs no execute privilege.
revoke all on function public.sync_supplier_commitment_amount_paid() from public, anon, authenticated;
