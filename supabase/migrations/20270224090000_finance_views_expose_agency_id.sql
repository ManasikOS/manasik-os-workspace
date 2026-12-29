-- The Finance review sweep reads these views with the service-role client, which skips row-level security, so it has to
-- filter by agency itself. None of the three exposed agency_id. It is appended as the last column (CREATE OR REPLACE VIEW
-- only allows that), the rest of each definition is unchanged, and security_invoker stays on, so a signed-in session is
-- still scoped by row-level security as before. Grants are kept by CREATE OR REPLACE.

create or replace view public.finance_payment_rows
with (security_invoker = true) as
 SELECT p.id,
    p.payment_reference,
    p.booking_id,
    p.departure_group_id,
    p.amount,
    p.currency,
    p.paid_at,
    p.method,
    p.reference_number,
    p.proof_path,
    p.status,
    p.verified_at,
    p.verified_by,
    p.verified_by_name,
    p.reverses_payment_id,
    p.reversal_reason,
    p.receipt_number,
    p.receipt_issued_at,
    p.internal_note,
    p.recorded_by,
    p.recorded_by_name,
    p.created_at,
    b.booking_reference,
    b.primary_contact_name,
    g.group_name,
    g.group_code,
    ( SELECT string_agg(m.label, ', '::text ORDER BY m.sequence) AS string_agg
           FROM payment_allocations a
             JOIN booking_payment_milestones m ON m.id = a.milestone_id
          WHERE a.payment_id = p.id) AS allocated_to,
    ( SELECT COALESCE(sum(a.amount), 0::numeric) AS "coalesce"
           FROM payment_allocations a
          WHERE a.payment_id = p.id) AS allocated_amount,
    orig.payment_reference AS reverses_payment_reference,
    p.agency_id
   FROM payments p
     JOIN departure_group_bookings b ON b.id = p.booking_id
     JOIN departure_groups g ON g.id = p.departure_group_id
     LEFT JOIN payments orig ON orig.id = p.reverses_payment_id;

create or replace view public.finance_receivable_rows
with (security_invoker = true) as
 SELECT b.id AS booking_id,
    b.booking_reference,
    b.primary_contact_name,
    b.primary_contact_phone,
    b.traveller_count,
    b.booking_status,
    b.total_booking_value,
    b.amount_paid,
    b.outstanding_balance,
    b.next_due_at,
    COALESCE(b.finance_owner_name, g.finance_owner_name) AS finance_owner_name,
    g.id AS departure_group_id,
    g.group_name,
    g.group_code,
    g.branch,
    g.departure_date,
    (s.pricing_snapshot ->> 'advance_deposit'::text)::numeric AS advance_deposit,
    COALESCE(s.pricing_snapshot ->> 'currency'::text, 'LKR'::text) AS currency,
    m.id AS next_milestone_id,
    m.label AS next_milestone_label,
    m.milestone_type AS next_milestone_type,
    m.amount AS next_milestone_amount,
    m.paid_amount AS next_milestone_paid,
    m.due_at AS next_milestone_due_at,
    ( SELECT count(*) AS count
           FROM booking_payment_milestones mm
          WHERE mm.booking_id = b.id AND NOT mm.waived AND mm.paid_amount < mm.amount AND mm.due_at < now()) AS overdue_milestone_count,
    ( SELECT COALESCE(sum(mm.amount - mm.paid_amount), 0::numeric) AS "coalesce"
           FROM booking_payment_milestones mm
          WHERE mm.booking_id = b.id AND NOT mm.waived AND mm.paid_amount < mm.amount AND mm.due_at < now()) AS overdue_amount,
    ( SELECT count(*) AS count
           FROM refund_requests r
          WHERE r.booking_id = b.id AND (r.status = ANY (ARRAY['PENDING_APPROVAL'::text, 'APPROVED'::text]))) AS open_refund_count,
    b.agency_id
   FROM departure_group_bookings b
     JOIN departure_groups g ON g.id = b.departure_group_id
     LEFT JOIN departure_group_package_snapshots s ON s.departure_group_id = g.id
     LEFT JOIN LATERAL ( SELECT mm.id,
            mm.booking_id,
            mm.departure_group_id,
            mm.sequence,
            mm.label,
            mm.milestone_type,
            mm.amount,
            mm.due_at,
            mm.paid_amount,
            mm.paid_at,
            mm.due_at_changed_at,
            mm.due_at_previous,
            mm.due_at_change_reason,
            mm.waived,
            mm.note,
            mm.created_at,
            mm.updated_at
           FROM booking_payment_milestones mm
          WHERE mm.booking_id = b.id AND NOT mm.waived AND mm.paid_amount < mm.amount
          ORDER BY mm.due_at, mm.sequence
         LIMIT 1) m ON true;

create or replace view public.finance_supplier_payable_rows
with (security_invoker = true) as
 SELECT c.id AS commitment_id,
    c.reference_code,
    c.service_category,
    c.service_label,
    c.booking_reference AS service_booking_reference,
    c.status AS commitment_status,
    c.amount,
    c.amount_paid,
    GREATEST(COALESCE(c.amount, 0::numeric) - c.amount_paid, 0::numeric) AS outstanding_amount,
    c.currency,
    c.payment_due_at,
    c.owner_name,
    s.id AS supplier_id,
    s.name AS supplier_name,
    s.supplier_code,
    g.id AS departure_group_id,
    g.group_name,
    g.group_code,
    c.agency_id
   FROM supplier_commitments c
     JOIN suppliers s ON s.id = c.supplier_id
     JOIN departure_groups g ON g.id = c.departure_group_id
  WHERE c.status <> 'CANCELLED'::text;
