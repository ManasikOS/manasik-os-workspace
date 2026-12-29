begin;

-- Refund payout, verification, reversal, refund cap, invoice status, credit note limit and bank match guards
-- (20270219090000_finance_atomic_ledger_commands.sql, 20270219090100_finance_status_and_reconciliation_guards.sql).

create extension if not exists pgtap with schema extensions;
select plan(41);

insert into public.agencies (id, name, slug) values ('10000000-0000-4000-8000-0000000000f1', 'Ledger Agency', 'ledger-agency');
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
  ('11000000-0000-4000-8000-0000000000f1', 'authenticated', 'authenticated', 'finance@ledger.test', '', now(), '{}', '{}', now(), now()),
  ('12000000-0000-4000-8000-0000000000f1', 'authenticated', 'authenticated', 'ops@ledger.test', '', now(), '{}', '{}', now(), now());
insert into public.staff_profiles (id, agency_id, full_name, email, role, status) values
  ('11000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-0000000000f1', 'Finance', 'finance@ledger.test', 'FINANCE', 'ACTIVE'),
  ('12000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-0000000000f1', 'Operations', 'ops@ledger.test', 'OPERATIONS', 'ACTIVE');
insert into public.departure_groups (id, agency_id, group_name, group_code, departure_date, return_date, capacity, held_seats) values
  ('1a000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-0000000000f1', 'Ledger Group', 'LEDGER', current_date + 60, current_date + 70, 10, 2);
insert into public.departure_group_bookings (id, agency_id, departure_group_id, booking_reference, booking_status, traveller_count, total_booking_value, outstanding_balance, currency) values
  ('1b000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-0000000000f1', '1a000000-0000-4000-8000-0000000000f1', 'LEDGER-BK', 'HELD', 2, 1000, 1000, 'LKR');
insert into public.booking_payment_milestones (id, agency_id, booking_id, departure_group_id, sequence, label, amount, due_at) values
  ('1c000000-0000-4000-8000-0000000000f1', '10000000-0000-4000-8000-0000000000f1', '1b000000-0000-4000-8000-0000000000f1', '1a000000-0000-4000-8000-0000000000f1', 1, 'Deposit', 300, now() + interval '5 days'),
  ('1c000000-0000-4000-8000-0000000000f2', '10000000-0000-4000-8000-0000000000f1', '1b000000-0000-4000-8000-0000000000f1', '1a000000-0000-4000-8000-0000000000f1', 2, 'Final', 700, now() + interval '30 days');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"11000000-0000-4000-8000-0000000000f1","role":"authenticated"}';

insert into public.invoices (id, invoice_number, invoice_type, booking_id, milestone_id, amount, status) values
  ('1d000000-0000-4000-8000-0000000000f1', 'L-1', 'DEPOSIT', '1b000000-0000-4000-8000-0000000000f1', '1c000000-0000-4000-8000-0000000000f1', 300, 'ISSUED'),
  ('1d000000-0000-4000-8000-0000000000f2', 'L-2', 'BOOKING', '1b000000-0000-4000-8000-0000000000f1', null, 1000, 'ISSUED'),
  ('1d000000-0000-4000-8000-0000000000f3', 'L-3', 'BOOKING', '1b000000-0000-4000-8000-0000000000f1', null, 1000, 'DRAFT');
insert into public.payments (id, payment_reference, booking_id, departure_group_id, amount, paid_at, method, reference_number, status, pending_allocations) values
  ('1e000000-0000-4000-8000-0000000000f1', 'P-1', '1b000000-0000-4000-8000-0000000000f1', '1a000000-0000-4000-8000-0000000000f1', 400, now(), 'CASH', 'REF-1', 'PENDING_VERIFICATION',
    '[{"milestone_id":"1c000000-0000-4000-8000-0000000000f1","amount":300},{"milestone_id":"1c000000-0000-4000-8000-0000000000f2","amount":700}]');

-- Duplicate reference
select throws_ok($$insert into public.payments (payment_reference, booking_id, departure_group_id, amount, paid_at, method, reference_number)
  values ('P-X', '1b000000-0000-4000-8000-0000000000f1', '1a000000-0000-4000-8000-0000000000f1', 5, now(), 'CASH', ' REF-1 ')$$, '23505', 'PAYMENT_REFERENCE_DUPLICATE', 'The same reference is refused for one booking');

-- Verify
select is(public.verify_booking_payment_atomic('1e000000-0000-4000-8000-0000000000f1', 'RCT', '11000000-0000-4000-8000-0000000000f1', 'Finance') ->> 'ok', 'true', 'A pending payment is verified');
select is(public.verify_booking_payment_atomic('1e000000-0000-4000-8000-0000000000f1', 'RCT', '11000000-0000-4000-8000-0000000000f1', 'Finance') ->> 'ok', 'false', 'Verifying again is refused');
select is((select amount_paid from public.departure_group_bookings where id = '1b000000-0000-4000-8000-0000000000f1'), 400.00, 'The money is counted once');
select is((select outstanding_balance from public.departure_group_bookings where id = '1b000000-0000-4000-8000-0000000000f1'), 600.00, 'The balance follows');
select is((select booking_status from public.departure_group_bookings where id = '1b000000-0000-4000-8000-0000000000f1'), 'CONFIRMED', 'A held booking that pays is confirmed');
select results_eq($$select booked_seats, held_seats, available_seats from public.departure_groups where id = '1a000000-0000-4000-8000-0000000000f1'$$, $$values (2, 0, 8)$$, 'Its seats move from held to booked');
select results_eq($$select amount from public.payment_allocations order by amount desc$$, array[300.00, 100.00]::numeric[], 'Allocations are cut to the money received');
select is((select sum(paid_amount) from public.booking_payment_milestones), 400.00, 'The schedule shows the money received');
select is((select next_due_at from public.departure_group_bookings where id = '1b000000-0000-4000-8000-0000000000f1'), (select due_at from public.booking_payment_milestones where label = 'Final'), 'The next due date moves to the second instalment');
select isnt((select receipt_number from public.payments where payment_reference = 'P-1'), null, 'A receipt number is issued');
select is((select status from public.invoices where invoice_number = 'L-1'), 'PAID', 'The deposit invoice is paid');
select is((select status from public.invoices where invoice_number = 'L-2'), 'ISSUED', 'The booking invoice is still open');

-- Pay the rest with evidence
insert into public.payments (id, payment_reference, booking_id, departure_group_id, amount, paid_at, method, status) values
  ('1e000000-0000-4000-8000-0000000000f2', 'P-2', '1b000000-0000-4000-8000-0000000000f1', '1a000000-0000-4000-8000-0000000000f1', 600, now(), 'CASH', 'PENDING_VERIFICATION'),
  ('1e000000-0000-4000-8000-0000000000f3', 'P-3', '1b000000-0000-4000-8000-0000000000f1', '1a000000-0000-4000-8000-0000000000f1', 50, now(), 'CASH', 'PENDING_VERIFICATION');
select is(public.verify_booking_payment_atomic('1e000000-0000-4000-8000-0000000000f2', 'RCT', null, 'Finance') ->> 'ok', 'true', 'The final payment is verified');
select is((select status from public.invoices where invoice_number = 'L-2'), 'PAID', 'The booking invoice becomes paid when the balance reaches zero');
select is(public.verify_booking_payment_atomic('1e000000-0000-4000-8000-0000000000f3', 'RCT', null, 'Finance') ->> 'ok', 'false', 'A payment above the balance is refused');
select is((select status from public.payments where payment_reference = 'P-3'), 'PENDING_VERIFICATION', 'and stays pending');

-- Reverse
select is(public.reverse_booking_payment_atomic('1e000000-0000-4000-8000-0000000000f3', 'typed twice', 'PAY', null, 'Finance') ->> 'ok', 'true', 'A pending payment is voided');
select is((select amount_paid from public.departure_group_bookings where id = '1b000000-0000-4000-8000-0000000000f1'), 1000.00, 'Voiding does not touch the balance');
select is(public.reverse_booking_payment_atomic('1e000000-0000-4000-8000-0000000000f1', 'bounced', 'PAY', null, 'Finance') ->> 'ok', 'true', 'A completed payment is reversed');
select is(public.reverse_booking_payment_atomic('1e000000-0000-4000-8000-0000000000f1', 'bounced', 'PAY', null, 'Finance') ->> 'ok', 'false', 'Reversing again is refused');
select is((select amount_paid from public.departure_group_bookings where id = '1b000000-0000-4000-8000-0000000000f1'), 600.00, 'The money is taken back once');
select is((select count(*) from public.payments where amount = -400 and status = 'REVERSED'), 1::bigint, 'One reversal row is written');
select results_eq($$select status from public.invoices where invoice_number in ('L-1', 'L-2') order by invoice_number$$, array['ISSUED', 'ISSUED'], 'Both invoices are open again');

-- Refund
select is(public.create_refund_request_atomic('1b000000-0000-4000-8000-0000000000f1', '1a000000-0000-4000-8000-0000000000f1', 500, 'OVERPAYMENT', null, null, 'Finance') ->> 'ok', 'true', 'A refund within the paid amount is requested');
select is(public.create_refund_request_atomic('1b000000-0000-4000-8000-0000000000f1', '1a000000-0000-4000-8000-0000000000f1', 101, 'OVERPAYMENT', null, null, 'Finance') ->> 'ok', 'false', 'A second request above what is left is refused');
select is((select public.pay_booking_refund_atomic(id, 'CASH', null, null, 'PAY', null, 'Finance') ->> 'ok' from public.refund_requests), 'false', 'An unapproved refund cannot be paid');
update public.refund_requests set status = 'APPROVED', decided_by_name = 'Finance';
select is((select public.pay_booking_refund_atomic(id, 'CASH', null, null, 'PAY', null, 'Finance') ->> 'ok' from public.refund_requests), 'true', 'An approved refund is paid');
select is((select public.pay_booking_refund_atomic(id, 'CASH', null, null, 'PAY', null, 'Finance') ->> 'ok' from public.refund_requests), 'false', 'Paying again is refused');
select is((select amount_paid from public.departure_group_bookings where id = '1b000000-0000-4000-8000-0000000000f1'), 100.00, 'The refund is deducted once');
select is((select sum(amount) from public.payments where status in ('COMPLETED', 'REFUNDED')), 100.00, 'The ledger agrees with the booking');
select is((select sum(amount) from public.report_payment_facts), 100.00, 'Report collections are net of refunds');

-- Credit notes
select throws_ok($$insert into public.invoices (invoice_number, invoice_type, booking_id, amount, status, credit_note_of) values ('C-0', 'REFUND_CREDIT_NOTE', '1b000000-0000-4000-8000-0000000000f1', 1000, 'ISSUED', '1d000000-0000-4000-8000-0000000000f3')$$, '23514', null, 'A draft cannot be credited');
select lives_ok($$insert into public.invoices (invoice_number, invoice_type, booking_id, amount, status, credit_note_of) values ('C-1', 'REFUND_CREDIT_NOTE', '1b000000-0000-4000-8000-0000000000f1', 1000, 'ISSUED', '1d000000-0000-4000-8000-0000000000f2')$$, 'An issued invoice can be credited');
select throws_ok($$insert into public.invoices (invoice_number, invoice_type, booking_id, amount, status, credit_note_of) values ('C-2', 'REFUND_CREDIT_NOTE', '1b000000-0000-4000-8000-0000000000f1', 1000, 'ISSUED', '1d000000-0000-4000-8000-0000000000f2')$$, '23514', null, 'but not beyond its total');

-- Bank matches
insert into public.bank_transactions (id, statement_date, description, amount, currency) values
  ('1f000000-0000-4000-8000-0000000000f1', current_date, 'one', 600, 'LKR'), ('1f000000-0000-4000-8000-0000000000f2', current_date, 'two', 600, 'LKR'), ('1f000000-0000-4000-8000-0000000000f3', current_date, 'three', 600, 'USD');
select throws_ok($$insert into public.reconciliation_matches (bank_transaction_id, matched_type, matched_id, matched_amount, matched_label) values ('1f000000-0000-4000-8000-0000000000f3', 'PAYMENT', '1e000000-0000-4000-8000-0000000000f2', 600, 'x')$$, '23514', null, 'A match across currencies is refused');
select lives_ok($$with m as (insert into public.reconciliation_matches (id, bank_transaction_id, matched_type, matched_id, matched_amount, matched_label) values ('2f000000-0000-4000-8000-0000000000f1', '1f000000-0000-4000-8000-0000000000f1', 'PAYMENT', '1e000000-0000-4000-8000-0000000000f2', 600, 'x') returning 1) select * from m$$, 'A payment is matched to a bank line');
select lives_ok($$insert into public.reconciliation_match_lines (match_id, target_type, target_id, amount, label) values ('2f000000-0000-4000-8000-0000000000f1', 'PAYMENT', '1e000000-0000-4000-8000-0000000000f2', 600, 'x')$$, 'A split match can list the payment its header names');
select throws_ok($$insert into public.reconciliation_matches (bank_transaction_id, matched_type, matched_id, matched_amount, matched_label) values ('1f000000-0000-4000-8000-0000000000f2', 'PAYMENT', '1e000000-0000-4000-8000-0000000000f2', 600, 'x')$$, '23514', null, 'The same payment cannot settle a second bank line');

-- Another role
set local "request.jwt.claims" = '{"sub":"12000000-0000-4000-8000-0000000000f1","role":"authenticated"}';
select is(public.reverse_booking_payment_atomic('1e000000-0000-4000-8000-0000000000f2', 'x', 'PAY', null, 'Ops') ->> 'ok', 'false', 'Operations cannot reverse a payment');
reset role;
select is((select status from public.payments where payment_reference = 'P-2'), 'COMPLETED', 'and nothing changed');

select * from finish();
rollback;
