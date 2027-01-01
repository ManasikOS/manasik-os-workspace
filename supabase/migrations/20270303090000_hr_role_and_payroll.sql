-- HR role and staff payroll.
--
-- HR sets salaries and guide trip fees and prepares a monthly pay run; Finance
-- records the payment. Status changes go through the functions below, so no
-- client can mark a run paid by updating the row.

-- ── A. The HR role ───────────────────────────────────────────────────────────

alter table public.staff_profiles drop constraint if exists staff_profiles_role_check;
alter table public.staff_profiles add constraint staff_profiles_role_check
  check (role in ('ADMIN','CEO','FINANCE','MARKETING','OPERATIONS','VISA','GUIDE','HR'));

alter table public.agency_members drop constraint if exists agency_members_role_check;
alter table public.agency_members add constraint agency_members_role_check
  check (role in ('ADMIN','CEO','FINANCE','MARKETING','OPERATIONS','VISA','GUIDE','HR'));

alter table public.staff_roles drop constraint if exists staff_roles_base_role_check;
alter table public.staff_roles add constraint staff_roles_base_role_check
  check (base_role in ('ADMIN','CEO','FINANCE','MARKETING','OPERATIONS','VISA','GUIDE','HR'));

create or replace function public.sync_staff_profile_to_agency_membership() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role or new.status is distinct from old.status then
    update public.agency_members
    set role = case
                  when new.role in ('ADMIN','CEO','FINANCE','MARKETING','OPERATIONS','VISA','GUIDE','HR')
                  then new.role
                  else role
                end,
        status = case new.status
                    when 'ACTIVE'            then 'ACTIVE'
                    when 'INVITED'           then 'INVITED'
                    when 'DEACTIVATED'       then 'REMOVED'
                    when 'SEASONAL_INACTIVE' then 'SUSPENDED'
                    else status
                  end
    where user_id = new.id and agency_id = new.agency_id;
  end if;
  return new;
end;
$$;

insert into public.staff_roles (agency_id, name, description, base_role, is_system)
select a.id, 'HR', 'Staff pay and payroll preparation.', 'HR', true
from public.agencies a
on conflict (agency_id, name) do nothing;

-- Stored permissions for the HR system role, generated from capabilitiesFor*("HR").
insert into public.role_permissions (role_id, module, capabilities)
select r.id, v.module, v.capabilities
from public.staff_roles r
cross join (values
  ('agents', '{"viewModule":false,"onboardAgent":false,"setCreditLimit":false,"allocatePackages":false,"approveAgentBooking":false,"viewAgentMargin":false,"settleCommissions":false}'::jsonb),
  ('ai_agent', '{"viewModule":false,"editSettings":false,"manageKnowledgeBase":false,"viewAnalytics":false}'::jsonb),
  ('analytics', '{"viewModule":false,"viewGrowth":false,"viewSales":false,"viewFinance":false,"viewMargin":false,"viewSupplier":false,"viewServiceQuality":false,"viewAllBranches":false,"exportAnalytics":false}'::jsonb),
  ('bookings', '{"viewModule":false,"createBooking":false,"editCommercials":false,"addTraveller":false,"changePackageOrGroup":false,"transferBooking":false,"cancelBooking":false,"approveDiscount":false,"viewFinancials":false,"viewSensitiveTravellerData":false,"assignOwners":false,"exportBookings":false,"assignedGroupOnly":false}'::jsonb),
  ('departure_groups', '{"viewModule":false,"createGroup":false,"editGroupDetails":false,"cancelOrArchiveGroup":false,"overrideCapacityAndPrice":false,"manageFlights":false,"manageAccommodation":false,"manageTransport":false,"manageRooming":false,"unlockRoomAssignments":false,"manageReadiness":false,"manageTasks":false,"manageDocumentsAndVisa":false,"addBookings":false,"cancelBookings":false,"viewFinance":false,"recordPayments":false,"viewSupplierCosts":false,"viewSensitiveTravellerData":false,"sendGroupCommunications":false,"exportReports":false,"restrictedToAssignedGroups":false,"manageTravellerCustomisations":false,"approveDiscounts":false,"viewPilgrimPricing":false,"eraseTravellerData":false}'::jsonb),
  ('documents', '{"viewModule":false,"viewDocumentFile":false,"uploadOnBehalf":false,"verifyDocuments":false,"requestRework":false,"waiveRequirement":false,"assignReviewer":false,"sendReminders":false,"runAiScan":false,"viewAiFindings":false,"overrideAiFinding":false,"manageAgentSettings":false,"bulkActions":false,"exportChecklist":false,"exportVisaPack":false,"downloadVerifiedFiles":false,"readOnly":false,"scopedToPaymentProof":false}'::jsonb),
  ('field_ops', '{"viewModule":false,"manageFlights":false,"issueTickets":false,"manageHotelContracts":false,"manageRooming":false,"unlockRoomAssignments":false,"manageTransport":false,"manageItinerary":false,"publishItinerary":false,"exportManifest":false,"viewSupplierCosts":false,"assignedGroupOnly":false}'::jsonb),
  ('finance', '{"viewModule":false,"viewReceivables":false,"viewLedger":false,"viewInvoices":false,"viewSupplierPayables":false,"viewRefunds":false,"viewReconciliation":false,"manageReconciliation":false,"recordPayments":false,"verifyPayments":false,"reversePayments":false,"createInvoices":false,"sendInvoices":false,"voidInvoices":false,"recordSupplierPayments":false,"requestRefunds":false,"approveRefunds":false,"applyAdjustments":false,"approveAdjustments":false,"changeMilestoneDueDates":false,"assignFinanceOwner":false,"sendReminders":false,"exportFinanceReport":false,"viewPaymentStatusOnly":false,"readOnly":false}'::jsonb),
  ('guides', '{"viewModule":false,"manageRoster":false,"assignGuides":false,"viewGuideWorkload":false,"viewAssignedManifest":false,"submitCheckin":false,"recordHandover":false,"viewPilgrimContacts":false,"viewMedicalFlags":false}'::jsonb),
  ('inbox', '{"viewModule":false,"takeControl":false,"releaseToAi":false,"sendMessage":false,"closeConversation":false,"deleteConversation":false,"assignConversation":false,"retryFailedJob":false,"convertConversation":false,"manageSavedReplies":false,"saveAttachmentToDocuments":false,"openFinanceReview":false,"reviewPassportFields":false,"saveMediaToVault":false,"assignVisaOfficer":false}'::jsonb),
  ('insights', '{"viewModule":false,"viewInsight":false,"dismissInsight":false,"actOnInsight":false,"manageAiSettings":false,"viewAiActionHistory":false,"viewShadowResults":false,"manageAiSurfaces":false,"reviewAiFeedback":false,"runGenerators":false,"approveInboxAnswer":false}'::jsonb),
  ('leads', '{"viewModule":false,"createLead":false,"editLead":false,"changeStage":false,"assignLeads":false,"logContact":false,"addNote":false,"sendQuote":false,"findGroups":false,"convertToBooking":false,"mergeDuplicates":false,"deleteLead":false,"manageSourcesAndAutomation":false,"clearDoNotContact":false,"exportLeads":false,"viewPipelineValue":false,"viewAnalytics":false,"viewAllOwners":false,"convertedOnly":false,"useCopilot":false,"applyCopilotChanges":false,"draftCustomerReply":false,"createQuoteDraft":false,"applyUnrestrictedDiscount":false,"viewQuotes":false}'::jsonb),
  ('marketing', '{"viewModule":false,"manageCampaigns":false,"manageCampaignStatus":false,"editSpend":false,"useAudienceForBroadcast":false,"manageContent":false,"viewAttribution":false,"actOnDiagnosis":false}'::jsonb),
  ('operations', '{"viewModule":false,"createTask":false,"editTask":false,"reassignTask":false,"bulkUpdateTasks":false,"completeTask":false,"viewSupplierBoard":false,"requestSupplier":false,"confirmSupplier":false,"addSupplierBooking":false,"manageFlights":false,"manageAccommodation":false,"manageRooming":false,"manageTransport":false,"assignGuide":false,"generateRunSheet":false,"exportManifest":false,"viewReadinessMatrix":false,"viewSupplierCosts":false,"viewFinanceBlockers":false,"viewPilgrimContactDetails":false,"exportOperationsReport":false,"acknowledgeInboxHandoff":false,"readOnly":false,"assignedGroupOnly":false}'::jsonb),
  ('packages', '{"viewModule":false,"createPackage":false,"editPackage":false,"publishPackage":false,"duplicatePackage":false,"archiveOrRestorePackage":false,"deletePackage":false,"toggleFeatured":false,"viewInternalFinance":false,"exportCatalogue":false,"createGroupFromPackage":false,"editSensitiveTerms":false,"approvePackageChanges":false}'::jsonb),
  ('pilgrims', '{"viewModule":false,"createPilgrim":false,"editPersonalDetails":false,"viewPassportAndIdentity":false,"viewDocuments":false,"uploadDocuments":false,"verifyDocuments":false,"manageVisa":false,"viewPayments":false,"recordPayments":false,"manageTravelAndRooming":false,"viewMedical":false,"editMedical":false,"manageSupportRequests":false,"viewEmergencyContact":false,"sendCommunications":false,"moveOrCancelPilgrim":false,"managePortalAccess":false,"exportPilgrims":false,"assignedGroupOnly":false}'::jsonb),
  ('quotes', '{"viewModule":false,"createQuote":false,"editQuote":false,"sendQuote":false,"applyDiscount":false,"applyUnrestrictedDiscount":false,"approveDiscount":false,"acceptOnBehalf":false,"rejectQuote":false,"convertToBooking":false,"viewMargin":false}'::jsonb),
  ('relationships', '{"viewModule":false,"configurePortal":false,"managePortalAccess":false,"draftAnnouncement":false,"approveAnnouncement":false,"sendAnnouncement":false,"manageSurveys":false,"viewResponses":false,"manageLoyalty":false,"awardCredit":false}'::jsonb),
  ('reports', '{"viewModule":false,"viewOverview":false,"viewSales":false,"viewFinance":false,"viewGroups":false,"viewPilgrims":false,"viewSuppliers":false,"viewSaved":false,"viewCostAndMargin":false,"viewAllBranches":false,"ownGroupsOnly":false,"createCustomReports":false,"saveReports":false,"shareSavedReports":false,"scheduleReports":false,"exportCsv":false,"exportExcel":false,"exportPdf":false}'::jsonb),
  ('settings', '{"viewModule":false,"viewOrganisation":false,"editOrganisation":false,"viewBranches":false,"editBranches":false,"viewBranding":false,"editBranding":false,"viewOperations":false,"editOperations":false,"viewCommunications":false,"editCommunications":false,"communicationsScopedToOwnRole":false,"viewFinance":false,"editFinance":false,"viewIntegrations":false,"editIntegrations":false,"viewSecurity":false,"editSecurity":false,"viewAuditLog":false,"editData":false,"exportData":false,"importData":false,"viewDangerZone":false,"managePackageApprovalPolicy":false}'::jsonb),
  ('suppliers', '{"viewModule":false,"createSupplier":false,"editSupplier":false,"deactivateSupplier":false,"setReliability":false,"viewContacts":false,"viewEmergencyContactsOnly":false,"manageContacts":false,"viewCommitments":false,"createCommitment":false,"requestCommitment":false,"confirmCommitment":false,"uploadEvidence":false,"disputeCommitment":false,"viewCosts":false,"viewPayments":false,"recordPayment":false,"viewInternalNotes":false,"importExport":false,"readOnly":false,"assignedGroupOnly":false}'::jsonb),
  ('support', '{"viewModule":false,"createCase":false,"assignCase":false,"escalate":false,"resolveCase":false,"closeCase":false,"viewMedicalDetail":false,"viewComplaints":false,"runPostTripReview":false}'::jsonb),
  ('team', '{"viewModule":true,"viewFullDirectory":true,"inviteStaff":false,"editProfile":false,"changeRole":false,"deactivateStaff":false,"assignGroups":false,"viewWorkload":false,"viewSecurityTab":false,"manageSessionsAndPasswords":false,"exportTeamList":false,"exportAccessAudit":false,"viewOwnProfileOnly":false}'::jsonb),
  ('visa', '{"viewModule":false,"viewApplicationDetail":false,"viewVisaNumberAndFile":false,"viewFullPassportNumber":false,"createBatch":false,"manageBatch":false,"markSubmitted":false,"recordStatusCheck":false,"recordIssuedVisa":false,"verifyIssuedVisa":false,"amendIssuedVisa":false,"recordRejection":false,"requestRework":false,"assignOfficer":false,"uploadVisaEvidence":false,"sendReminders":false,"runAiAssistant":false,"exportSubmissionPack":false,"exportRiskReport":false,"viewGroupRiskBoard":false,"viewPaymentBlockersOnly":false,"readOnly":false,"assignedGroupOnly":false,"configureThresholds":false}'::jsonb)
) as v(module, capabilities)
where r.base_role = 'HR' and r.is_system
on conflict (role_id, module) do nothing;

-- HR needs the staff directory to set pay.
alter policy "staff_profiles_select" on public.staff_profiles
  using (
    agency_id = (select public.current_agency_id())
    and (id = (select auth.uid()) or (select public.current_staff_role()) = any (array['ADMIN'::text, 'CEO'::text, 'HR'::text]))
  );

-- ── B. Payroll tables ────────────────────────────────────────────────────────

create table public.staff_pay_profiles (
  id               uuid primary key default gen_random_uuid(),
  agency_id        uuid not null default public.current_agency_id() references public.agencies (id) on delete cascade,
  staff_id         uuid not null references public.staff_profiles (id) on delete cascade,
  monthly_salary   numeric(14, 2) not null default 0 check (monthly_salary >= 0),
  default_trip_fee numeric(14, 2) not null default 0 check (default_trip_fee >= 0),
  updated_by_name  text not null default 'Staff',
  updated_at       timestamptz not null default now(),
  unique (agency_id, staff_id)
);

create table public.guide_trip_fees (
  id                 uuid primary key default gen_random_uuid(),
  agency_id          uuid not null default public.current_agency_id() references public.agencies (id) on delete cascade,
  departure_group_id uuid not null references public.departure_groups (id) on delete cascade,
  staff_id           uuid not null references public.staff_profiles (id) on delete cascade,
  amount             numeric(14, 2) not null check (amount > 0),
  currency           text not null,
  created_by_name    text not null default 'Staff',
  created_at         timestamptz not null default now(),
  unique (departure_group_id, staff_id)
);
create index guide_trip_fees_staff_idx on public.guide_trip_fees (staff_id);

create table public.pay_runs (
  id                uuid primary key default gen_random_uuid(),
  agency_id         uuid not null default public.current_agency_id() references public.agencies (id) on delete cascade,
  period_month      date not null check (extract(day from period_month) = 1),
  currency          text not null,
  status            text not null default 'DRAFT' check (status in ('DRAFT', 'SUBMITTED', 'PAID')),
  created_by        uuid references auth.users (id) on delete set null,
  created_by_name   text not null default 'Staff',
  created_at        timestamptz not null default now(),
  submitted_at      timestamptz,
  return_note       text,
  paid_on           date,
  paid_by           uuid references auth.users (id) on delete set null,
  paid_by_name      text,
  payment_method    text check (payment_method in ('CASH', 'BANK_TRANSFER', 'CHEQUE', 'OTHER')),
  payment_reference text,
  unique (agency_id, period_month),
  constraint pay_runs_paid_shape check (status <> 'PAID' or (paid_on is not null and payment_method is not null))
);

create table public.pay_run_lines (
  id                 uuid primary key default gen_random_uuid(),
  agency_id          uuid not null default public.current_agency_id() references public.agencies (id) on delete cascade,
  pay_run_id         uuid not null references public.pay_runs (id) on delete cascade,
  staff_id           uuid not null references public.staff_profiles (id) on delete restrict,
  staff_name         text not null,
  kind               text not null check (kind in ('SALARY', 'TRIP_FEE', 'ALLOWANCE', 'DEDUCTION', 'ADVANCE')),
  -- Always positive; DEDUCTION and ADVANCE are subtracted when totalled.
  amount             numeric(14, 2) not null check (amount > 0),
  note               text,
  trip_fee_id        uuid references public.guide_trip_fees (id) on delete set null,
  departure_group_id uuid references public.departure_groups (id) on delete set null,
  created_at         timestamptz not null default now()
);
create index pay_run_lines_run_idx on public.pay_run_lines (pay_run_id);
create index pay_run_lines_staff_idx on public.pay_run_lines (staff_id);
-- A trip fee is paid once.
create unique index pay_run_lines_trip_fee_once on public.pay_run_lines (trip_fee_id) where trip_fee_id is not null;

-- ── C. Row level security ────────────────────────────────────────────────────

alter table public.staff_pay_profiles enable row level security;
alter table public.guide_trip_fees    enable row level security;
alter table public.pay_runs           enable row level security;
alter table public.pay_run_lines      enable row level security;

-- Pay is private: payroll roles see the agency's, everyone else only their own.
create policy staff_pay_profiles_select on public.staff_pay_profiles for select to authenticated
  using (agency_id = (select public.current_agency_id())
         and (staff_id = (select auth.uid()) or (select public.staff_role_in('ADMIN', 'CEO', 'HR', 'FINANCE'))));

create policy staff_pay_profiles_write on public.staff_pay_profiles for all to authenticated
  using (agency_id = (select public.current_agency_id()) and (select public.staff_role_in('ADMIN', 'HR')))
  with check (agency_id = (select public.current_agency_id()) and (select public.staff_role_in('ADMIN', 'HR'))
              and exists (select 1 from public.staff_profiles s where s.id = staff_id and s.agency_id = staff_pay_profiles.agency_id));

create policy guide_trip_fees_select on public.guide_trip_fees for select to authenticated
  using (agency_id = (select public.current_agency_id())
         and (staff_id = (select auth.uid()) or (select public.staff_role_in('ADMIN', 'CEO', 'HR', 'FINANCE'))));

create policy guide_trip_fees_write on public.guide_trip_fees for all to authenticated
  -- A fee already on a pay run can no longer be changed or removed.
  using (agency_id = (select public.current_agency_id()) and (select public.staff_role_in('ADMIN', 'HR'))
         and not exists (select 1 from public.pay_run_lines l where l.trip_fee_id = guide_trip_fees.id))
  with check (agency_id = (select public.current_agency_id()) and (select public.staff_role_in('ADMIN', 'HR'))
              and exists (select 1 from public.staff_profiles s where s.id = staff_id and s.agency_id = guide_trip_fees.agency_id)
              and exists (select 1 from public.departure_groups g where g.id = departure_group_id and g.agency_id = guide_trip_fees.agency_id));

-- Security definer so the pay_runs and pay_run_lines policies do not recurse into each other.
create or replace function public.is_on_pay_run(p_run uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.pay_run_lines where pay_run_id = p_run and staff_id = auth.uid())
$$;
revoke all on function public.is_on_pay_run(uuid) from public, anon;
grant execute on function public.is_on_pay_run(uuid) to authenticated;

create policy pay_run_lines_select on public.pay_run_lines for select to authenticated
  using (agency_id = (select public.current_agency_id())
         and (staff_id = (select auth.uid()) or (select public.staff_role_in('ADMIN', 'CEO', 'HR', 'FINANCE'))));

-- Lines change only while their run is a draft.
create policy pay_run_lines_insert on public.pay_run_lines for insert to authenticated
  with check (agency_id = (select public.current_agency_id()) and (select public.staff_role_in('ADMIN', 'HR'))
              and exists (select 1 from public.pay_runs r where r.id = pay_run_id and r.agency_id = pay_run_lines.agency_id and r.status = 'DRAFT')
              and exists (select 1 from public.staff_profiles s where s.id = staff_id and s.agency_id = pay_run_lines.agency_id));

create policy pay_run_lines_delete on public.pay_run_lines for delete to authenticated
  using (agency_id = (select public.current_agency_id()) and (select public.staff_role_in('ADMIN', 'HR'))
         and exists (select 1 from public.pay_runs r where r.id = pay_run_id and r.status = 'DRAFT'));

create policy pay_runs_select on public.pay_runs for select to authenticated
  using (agency_id = (select public.current_agency_id())
         and ((select public.staff_role_in('ADMIN', 'CEO', 'HR', 'FINANCE'))
              or public.is_on_pay_run(id)));

create policy pay_runs_delete_draft on public.pay_runs for delete to authenticated
  using (agency_id = (select public.current_agency_id()) and status = 'DRAFT' and (select public.staff_role_in('ADMIN', 'HR')));

-- ── D. Pay run actions ───────────────────────────────────────────────────────

-- Opens a draft for a month with each active person's salary and every unpaid
-- trip fee whose group has returned by the end of that month.
create or replace function public.create_pay_run(p_month date) returns uuid
  language plpgsql security definer set search_path = public as $$
declare
  v_agency uuid := public.current_agency_id();
  v_month  date := date_trunc('month', p_month)::date;
  v_currency text;
  v_name text;
  v_run uuid;
begin
  if v_agency is null or not coalesce(public.staff_role_in('ADMIN', 'HR'), false) then
    raise exception 'Only HR or an Admin can create a pay run.' using errcode = '42501';
  end if;
  select coalesce(default_currency, 'LKR') into v_currency from public.agency_settings where agency_id = v_agency limit 1;
  select full_name into v_name from public.staff_profiles where id = auth.uid();

  insert into public.pay_runs (agency_id, period_month, currency, created_by, created_by_name)
  values (v_agency, v_month, coalesce(v_currency, 'LKR'), auth.uid(), coalesce(v_name, 'Staff'))
  returning id into v_run;

  insert into public.pay_run_lines (agency_id, pay_run_id, staff_id, staff_name, kind, amount)
  select v_agency, v_run, s.id, s.full_name, 'SALARY', p.monthly_salary
  from public.staff_pay_profiles p
  join public.staff_profiles s on s.id = p.staff_id
  where p.agency_id = v_agency and s.agency_id = v_agency and s.status = 'ACTIVE' and p.monthly_salary > 0;

  insert into public.pay_run_lines (agency_id, pay_run_id, staff_id, staff_name, kind, amount, note, trip_fee_id, departure_group_id)
  select v_agency, v_run, s.id, s.full_name, 'TRIP_FEE', f.amount, g.group_name, f.id, g.id
  from public.guide_trip_fees f
  join public.staff_profiles s on s.id = f.staff_id
  join public.departure_groups g on g.id = f.departure_group_id
  where f.agency_id = v_agency
    and f.currency = coalesce(v_currency, 'LKR')
    and g.return_date < (v_month + interval '1 month')::date
    and not exists (select 1 from public.pay_run_lines l where l.trip_fee_id = f.id);

  return v_run;
end;
$$;

create or replace function public.submit_pay_run(p_run uuid) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.staff_role_in('ADMIN', 'HR'), false) then
    raise exception 'Only HR or an Admin can submit a pay run.' using errcode = '42501';
  end if;
  update public.pay_runs set status = 'SUBMITTED', submitted_at = now(), return_note = null
  where id = p_run and agency_id = public.current_agency_id() and status = 'DRAFT'
    and exists (select 1 from public.pay_run_lines l where l.pay_run_id = p_run);
  if not found then
    raise exception 'Only a draft pay run with at least one line can be submitted.' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.return_pay_run(p_run uuid, p_note text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.staff_role_in('ADMIN', 'FINANCE'), false) then
    raise exception 'Only Finance or an Admin can send a pay run back.' using errcode = '42501';
  end if;
  update public.pay_runs set status = 'DRAFT', submitted_at = null, return_note = nullif(trim(p_note), '')
  where id = p_run and agency_id = public.current_agency_id() and status = 'SUBMITTED';
  if not found then
    raise exception 'Only a submitted pay run can be sent back.' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.pay_pay_run(p_run uuid, p_paid_on date, p_method text, p_reference text) returns void
  language plpgsql security definer set search_path = public as $$
declare
  v_name text;
begin
  if not coalesce(public.staff_role_in('ADMIN', 'FINANCE'), false) then
    raise exception 'Only Finance or an Admin can record a salary payment.' using errcode = '42501';
  end if;
  select full_name into v_name from public.staff_profiles where id = auth.uid();
  update public.pay_runs
  set status = 'PAID', paid_on = p_paid_on, paid_by = auth.uid(), paid_by_name = coalesce(v_name, 'Staff'),
      payment_method = p_method, payment_reference = nullif(trim(p_reference), '')
  where id = p_run and agency_id = public.current_agency_id() and status = 'SUBMITTED';
  if not found then
    raise exception 'Only a submitted pay run can be paid.' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public.create_pay_run(date) from public, anon;
revoke all on function public.submit_pay_run(uuid) from public, anon;
revoke all on function public.return_pay_run(uuid, text) from public, anon;
revoke all on function public.pay_pay_run(uuid, date, text, text) from public, anon;
grant execute on function public.create_pay_run(date) to authenticated;
grant execute on function public.submit_pay_run(uuid) to authenticated;
grant execute on function public.return_pay_run(uuid, text) to authenticated;
grant execute on function public.pay_pay_run(uuid, date, text, text) to authenticated;
