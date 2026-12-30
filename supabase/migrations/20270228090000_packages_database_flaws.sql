-- Packages module: database flaws.
--
-- Functions and the view are copied from their latest definitions (20270120090100 / 090200 / 090300 / 090400, 20261006090000); only the lines the fix
-- needs differ. CREATE OR REPLACE keeps each function's existing grants and revokes. No signature, return type or column changes. No table data changes.
-- The size constraints are NOT VALID: existing rows are not scanned, but an already oversized row is refused on its next update.
-- Rollback: recreate the functions, view and policies from the files above; drop the trigger and its function, the two indexes and the two constraints;
-- grant insert, delete on public.agency_settings to authenticated.

-- 1. agency_settings: the approval-switch guard is BEFORE UPDATE only, so an ADMIN could delete the row and insert it again with the switches off.
--    Every row is created by provisioning (security definer, service_role); no signed-in path inserts or deletes one.
revoke insert, delete, truncate on public.agency_settings from anon, authenticated;

-- 2. A version is not stored again when the content has not changed.
create or replace function public.packages_record_version(p_package_id uuid)
returns public.package_versions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_agency uuid := public.current_agency_id();
  v_actor uuid := auth.uid();
  v_actor_name text;
  v_pkg public.packages;
  v_next integer;
  v_row public.package_versions;
begin
  if v_agency is null then
    raise exception 'Your session has no active agency.' using errcode = '28000';
  end if;

  select * into v_pkg from public.packages where id = p_package_id and agency_id = v_agency for update;
  if not found then
    raise exception 'That package no longer exists.' using errcode = 'P0002';
  end if;

  -- Nothing changed since the current version: keep it instead of storing the same content again.
  select * into v_row from public.package_versions where id = v_pkg.published_version_id and package_id = p_package_id;
  if found
     and v_row.snapshot - array['updated_at', 'status', 'previous_status', 'published_at', 'published_version_id']
       = to_jsonb(v_pkg) - array['updated_at', 'status', 'previous_status', 'published_at', 'published_version_id'] then
    return v_row;
  end if;

  select full_name into v_actor_name from public.staff_profiles where id = v_actor;

  select coalesce(max(version_number), 0) + 1 into v_next
    from public.package_versions where package_id = p_package_id;

  insert into public.package_versions
    (package_id, agency_id, version_number, snapshot, published_by, published_by_name)
  values
    (p_package_id, v_agency, v_next, to_jsonb(v_pkg) - 'published_version_id', v_actor, coalesce(v_actor_name, 'Staff'))
  returning * into v_row;

  update public.packages set published_version_id = v_row.id where id = p_package_id;
  return v_row;
end;
$$;

-- 3. Archive locks the package before counting, and no group can be attached to an Archived package.
create or replace function public.archive_package(
  p_package_id uuid,
  p_expected_updated_at timestamptz default null,
  p_reason text default null,
  p_force boolean default false
)
returns public.packages
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_agency uuid := public.current_agency_id();
  v_live_groups integer;
begin
  if not coalesce(public.staff_role_in('ADMIN', 'OPERATIONS'), false)
     or not coalesce(public.has_package_capability('archiveOrRestorePackage'), false) then
    raise exception 'Your role cannot archive packages.' using errcode = '42501';
  end if;
  if v_agency is null then
    raise exception 'Your session has no active agency.' using errcode = '28000';
  end if;

  -- Locked before counting, so a group cannot be attached between the count and the status change.
  perform 1 from public.packages where id = p_package_id and agency_id = v_agency for update;
  if not found then
    raise exception 'That package no longer exists.' using errcode = 'P0002';
  end if;

  select coalesce(live_group_count, 0) into v_live_groups
    from public.package_usage
    where package_id = p_package_id;
  v_live_groups := coalesce(v_live_groups, 0);

  if v_live_groups > 0 and not p_force then
    raise exception 'This package has % live departure group(s). Close sales instead, or force-archive with a reason.', v_live_groups
      using errcode = '22023';
  end if;

  if v_live_groups > 0 and p_force then
    if not coalesce(public.staff_role_in('ADMIN'), false) then
      raise exception 'Only an administrator can archive a package that still has live departure groups.' using errcode = '42501';
    end if;
    if p_reason is null or btrim(p_reason) = '' then
      raise exception 'A reason is required to archive a package that still has live departure groups.' using errcode = '22023';
    end if;
  end if;

  return public.packages_apply_status_transition(
    p_package_id, p_expected_updated_at,
    array['Draft', 'Open for Sale', 'Sales Closed'], 'Archived', 'ARCHIVED', p_reason
  );
end;
$$;

create or replace function public.departure_groups_reject_archived_package()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  -- FOR SHARE waits for an archive in progress and then reads the status it committed.
  select status into v_status from public.packages where id = new.package_template_id and agency_id = new.agency_id for share;
  if v_status = 'Archived' then
    raise exception 'This package is archived. Restore it before adding departure groups to it.' using errcode = '22023';
  end if;
  return null;
end;
$$;

revoke all on function public.departure_groups_reject_archived_package() from public, anon, authenticated;

-- AFTER, not BEFORE: the departure store upserts, and a BEFORE INSERT trigger would also fire for the existing groups of a force-archived package.
drop trigger if exists departure_groups_reject_archived_package_insert on public.departure_groups;
create trigger departure_groups_reject_archived_package_insert
  after insert on public.departure_groups
  for each row when (new.package_template_id is not null)
  execute function public.departure_groups_reject_archived_package();

drop trigger if exists departure_groups_reject_archived_package_update on public.departure_groups;
create trigger departure_groups_reject_archived_package_update
  after update of package_template_id on public.departure_groups
  for each row when (new.package_template_id is not null and new.package_template_id is distinct from old.package_template_id)
  execute function public.departure_groups_reject_archived_package();

-- 4. Role and capability checks evaluated once per query instead of once per row. Same conditions.
alter policy "staff read packages" on public.packages
  using (
    agency_id = (select public.current_agency_id())
    and (select public.has_package_capability('viewModule'))
    and (
      (select public.staff_role_in('ADMIN', 'CEO', 'OPERATIONS', 'FINANCE', 'VISA'))
      or (
        (select public.staff_role_in('MARKETING'))
        and (status = 'Open for Sale' or owner_id = (select auth.uid()))
      )
    )
  );

alter policy "staff insert packages" on public.packages
  with check (
    agency_id = (select public.current_agency_id())
    and owner_id = (select auth.uid())
    and (
      (
        (select public.staff_role_in('ADMIN', 'OPERATIONS'))
        and ((select public.has_package_capability('createPackage')) or (select public.has_package_capability('duplicatePackage')))
      )
      or (
        (select public.staff_role_in('MARKETING'))
        and status = 'Draft'
        and featured = false
        and (select public.has_package_capability('duplicatePackage'))
      )
    )
  );

alter policy "staff update packages" on public.packages
  using (
    agency_id = (select public.current_agency_id())
    and (
      (
        (select public.staff_role_in('ADMIN', 'OPERATIONS'))
        and ((select public.has_package_capability('editPackage')) or (select public.has_package_capability('toggleFeatured')))
      )
      or (
        (select public.staff_role_in('MARKETING'))
        and (status = 'Open for Sale' or owner_id = (select auth.uid()))
        and (select public.has_package_capability('toggleFeatured'))
      )
    )
  )
  with check (
    agency_id = (select public.current_agency_id())
    and (
      (
        (select public.staff_role_in('ADMIN', 'OPERATIONS'))
        and ((select public.has_package_capability('editPackage')) or (select public.has_package_capability('toggleFeatured')))
      )
      or (
        (select public.staff_role_in('MARKETING'))
        and (status = 'Open for Sale' or owner_id = (select auth.uid()))
        and (select public.has_package_capability('toggleFeatured'))
      )
    )
  );

alter policy "staff read package versions" on public.package_versions
  using (
    agency_id = (select public.current_agency_id())
    and (select public.staff_role_in('ADMIN', 'CEO', 'OPERATIONS', 'FINANCE', 'MARKETING', 'VISA'))
    and exists (select 1 from public.packages p where p.id = package_versions.package_id)
  );

alter policy "staff read package activity" on public.package_activity_logs
  using (
    agency_id = (select public.current_agency_id())
    and (select public.staff_role_in('ADMIN', 'CEO', 'OPERATIONS', 'FINANCE', 'MARKETING', 'VISA'))
    and exists (select 1 from public.packages p where p.id = package_activity_logs.package_id)
  );

alter policy "staff read package change requests" on public.package_change_requests
  using (
    agency_id = (select public.current_agency_id())
    and (
      requested_by = (select auth.uid())
      or (
        (select public.staff_role_in('ADMIN', 'CEO', 'OPERATIONS'))
        and (select public.has_package_capability('viewModule'))
      )
    )
    and exists (select 1 from public.packages p where p.id = package_change_requests.package_id)
  );

-- 5. Usage is read per listed package.
create or replace function public.list_packages_with_usage(
  p_role text default null,
  p_current_user_id uuid default null
) returns table (
  id                                uuid,
  title                             text,
  internal_code                     text,
  description                       text,
  journey_type                      text,
  category                          text,
  package_category                  text,
  branch                            text,
  status                            text,
  visibility                        text,
  featured                          boolean,
  duration                          text,
  days                              integer,
  nights                            integer,
  max_pilgrims                      integer,
  default_capacity                  integer,
  cancellation_policy               text,
  itinerary_days                    integer,
  payment_milestones_count          integer,
  transport_requirements_count      integer,
  inclusions_count                  integer,
  exclusions_count                  integer,
  included_services_count           integer,
  document_requirements_count       integer,
  group_readiness_checklist_count   integer,
  archived_at                       timestamptz,
  created_at                        timestamptz,
  updated_at                        timestamptz,
  owner_id                          uuid,
  group_count                       bigint,
  live_group_count                  bigint,
  seats_booked                      bigint,
  seats_capacity                    bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    p.id, p.title, p.internal_code, p.description, p.journey_type, p.category,
    p.package_category, p.branch, p.status, p.visibility, p.featured,
    p.duration, p.days, p.nights, p.max_pilgrims, p.default_capacity,
    p.cancellation_policy, p.itinerary_days, p.payment_milestones_count,
    p.transport_requirements_count, p.inclusions_count, p.exclusions_count,
    p.included_services_count, p.document_requirements_count,
    p.group_readiness_checklist_count, p.archived_at, p.created_at, p.updated_at,
    p.owner_id,
    coalesce(u.group_count, 0)::bigint       as group_count,
    coalesce(u.live_group_count, 0)::bigint  as live_group_count,
    coalesce(u.seats_booked, 0)::bigint      as seats_booked,
    coalesce(u.seats_capacity, 0)::bigint    as seats_capacity
  from public.packages p
  -- lateral: the usage view is aggregated only for the packages the caller can read, not for every departure group.
  left join lateral (
    select pu.group_count, pu.live_group_count, pu.seats_booked, pu.seats_capacity
      from public.package_usage pu
     where pu.package_id = p.id
  ) u on true
  order by p.updated_at desc;
$$;

-- 6. COMPLETED and CLOSED groups are no longer live: they do not block archive or count towards seats. group_count still counts every group.
create or replace view public.package_usage
with (security_invoker = true) as
  select package_template_id                                        as package_id,
         count(*)                                                    as group_count,
         count(*) filter (where archived = false
                            and group_status not in ('CANCELLED', 'COMPLETED', 'CLOSED'))         as live_group_count,
         coalesce(sum(booked_seats) filter (where archived = false
                            and group_status not in ('CANCELLED', 'COMPLETED', 'CLOSED')), 0)     as seats_booked,
         coalesce(sum(capacity) filter (where archived = false
                            and group_status not in ('CANCELLED', 'COMPLETED', 'CLOSED')), 0)     as seats_capacity,
         count(*) filter (where archived = true)                     as archived_group_count,
         count(*) filter (where group_status = 'CANCELLED')          as cancelled_group_count
    from public.departure_groups
   where package_template_id is not null
   group by package_template_id;

comment on view public.package_usage is
  'One row per package template with departure-group counts and seat totals. `live_group_count`, `seats_booked` and `seats_capacity` cover only LIVE groups (not archived, CANCELLED, COMPLETED or CLOSED); `group_count` covers every group.';

-- 7. Replacing a waiting request needs the requester or an approver, and records who did it.
create or replace function public.submit_package_change(
  p_package_id uuid,
  p_content jsonb,
  p_expected_updated_at timestamptz,
  p_reason text default null,
  p_supersede boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_agency uuid := public.current_agency_id();
  v_actor uuid := auth.uid();
  v_actor_name text;
  v_row public.packages;
  v_unknown text[];
  v_key text;
  v_old jsonb;
  v_new jsonb;
  v_tier integer;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_basic jsonb := '{}'::jsonb;            -- column -> new value, saved at once
  v_pending jsonb := '{}'::jsonb;          -- column -> {old,new,tier}, waits for approval
  v_direct jsonb := '{}'::jsonb;           -- column -> {old,new,tier}, applied at once (approval switched off)
  v_direct_content jsonb := '{}'::jsonb;
  v_change jsonb;
  v_version public.package_versions;
  v_request_id uuid;
  v_existing public.package_change_requests;
  v_pending_cols text[] := '{}';
  v_applied_cols text[] := '{}';
  v_status text;
begin
  if not coalesce(public.staff_role_in('ADMIN', 'OPERATIONS'), false)
     or not coalesce(public.has_package_capability('editPackage'), false) then
    raise exception 'Your role cannot edit packages.' using errcode = '42501';
  end if;
  if v_agency is null then
    raise exception 'Your session has no active agency.' using errcode = '28000';
  end if;

  if p_content is null or jsonb_typeof(p_content) <> 'object' then
    raise exception 'The package content is missing.' using errcode = '22023';
  end if;
  select array_agg(k order by k) into v_unknown from jsonb_object_keys(p_content) as k where k <> all (public.package_content_columns());
  if v_unknown is not null then
    raise exception 'The package content has fields that cannot be published.' using errcode = '22023';
  end if;
  if p_expected_updated_at is null then
    raise exception 'The time you last loaded this package is missing.' using errcode = '22023';
  end if;

  select * into v_row from public.packages where id = p_package_id and agency_id = v_agency for update;
  if not found then
    raise exception 'That package no longer exists.' using errcode = 'P0002';
  end if;
  if v_row.status not in ('Open for Sale', 'Sales Closed') then
    raise exception 'This package is % — that is not a valid starting point for this action.', v_row.status using errcode = '22023';
  end if;
  if v_row.updated_at is distinct from p_expected_updated_at then
    raise exception 'This package changed elsewhere. Reload and try again.' using errcode = '40001';
  end if;

  -- What actually changes, split by tier.
  for v_key in select jsonb_object_keys(p_content) loop
    v_old := coalesce(to_jsonb(v_row) -> v_key, 'null'::jsonb);
    v_new := coalesce(p_content -> v_key, 'null'::jsonb);
    if v_old is not distinct from v_new then
      continue;
    end if;

    v_tier := public.package_field_tier(v_key);
    if v_key = 'itinerary' and public.package_itinerary_structure_changed(v_old, v_new) then
      v_tier := 2;
    end if;

    v_change := jsonb_build_object('old', v_old, 'new', v_new, 'tier', v_tier);
    if v_tier = 0 then
      v_basic := v_basic || jsonb_build_object(v_key, v_new);
    elsif public.package_change_requires_approval(v_tier) then
      v_pending := v_pending || jsonb_build_object(v_key, v_change);
    else
      v_direct := v_direct || jsonb_build_object(v_key, v_change);
      v_direct_content := v_direct_content || jsonb_build_object(v_key, v_new);
    end if;
  end loop;

  if v_basic = '{}'::jsonb and v_pending = '{}'::jsonb and v_direct = '{}'::jsonb then
    return jsonb_build_object('status', 'NONE', 'request_id', null, 'applied_columns', '[]'::jsonb, 'pending_columns', '[]'::jsonb);
  end if;

  if v_pending <> '{}'::jsonb or v_direct <> '{}'::jsonb then
    if not coalesce(public.has_package_capability('editSensitiveTerms'), false) then
      raise exception 'Your role cannot change payment or booking terms.' using errcode = '42501';
    end if;
    if char_length(v_reason) < 1 or char_length(v_reason) > 500 then
      raise exception 'A reason is required for changes to payment or booking terms.' using errcode = '22023';
    end if;
  end if;

  select full_name into v_actor_name from public.staff_profiles where id = v_actor;

  -- A waiting request for this package: refuse, or replace it when the caller said so.
  if v_pending <> '{}'::jsonb then
    select * into v_existing from public.package_change_requests where package_id = p_package_id and status = 'PENDING' for update;
    if found then
      if v_existing.expires_at <= now() then
        update public.package_change_requests set status = 'EXPIRED' where id = v_existing.id;
      elsif p_supersede then
        if v_existing.requested_by is distinct from v_actor
           and not coalesce(public.has_package_capability('approvePackageChanges'), false) then
          raise exception 'Only the requester or an approver can replace a waiting change.' using errcode = '42501';
        end if;
        update public.package_change_requests
           set status = 'SUPERSEDED', decided_by = v_actor, decided_by_name = coalesce(v_actor_name, 'Staff'), decided_at = now()
         where id = v_existing.id;
      else
        raise exception 'Another change is already waiting for approval for this package.' using errcode = '22023';
      end if;
    end if;
  end if;

  -- 1. Display-only changes are saved at once.
  if v_basic <> '{}'::jsonb then
    perform public.packages_apply_content(p_package_id, v_basic);
    v_applied_cols := v_applied_cols || array(select jsonb_object_keys(v_basic));
  end if;

  -- 2. Sensitive changes whose tier needs no approval are applied at once and recorded.
  if v_direct <> '{}'::jsonb then
    perform public.packages_apply_content(p_package_id, v_direct_content);
    if v_row.status = 'Open for Sale' then
      v_version := public.packages_record_version(p_package_id);
    end if;
    insert into public.package_change_requests
      (package_id, agency_id, status, highest_tier, changes, reason, requested_by, requested_by_name, approval_required,
       decided_by, decided_by_name, decided_at, applied_version_id)
    values
      (p_package_id, v_agency, 'APPLIED',
       (select max((value ->> 'tier')::integer) from jsonb_each(v_direct)), v_direct, v_reason, v_actor, coalesce(v_actor_name, 'Staff'), false,
       v_actor, coalesce(v_actor_name, 'Staff'), now(), v_version.id)
    returning id into v_request_id;
    insert into public.package_activity_logs
      (package_id, agency_id, actor_id, actor_name_snapshot, action_type, before_status, after_status, reason, message)
    values
      (p_package_id, v_agency, v_actor, coalesce(v_actor_name, 'Staff'), 'CHANGE_APPLIED', v_row.status, v_row.status, v_reason,
       'Changed ' || (select string_agg(k, ', ' order by k) from jsonb_object_keys(v_direct) as k) || '.');
    v_applied_cols := v_applied_cols || array(select jsonb_object_keys(v_direct));
  end if;

  -- 3. Sensitive changes whose tier needs approval wait for a second person.
  if v_pending <> '{}'::jsonb then
    insert into public.package_change_requests
      (package_id, agency_id, status, highest_tier, changes, reason, requested_by, requested_by_name, approval_required)
    values
      (p_package_id, v_agency, 'PENDING',
       (select max((value ->> 'tier')::integer) from jsonb_each(v_pending)), v_pending, v_reason, v_actor, coalesce(v_actor_name, 'Staff'), true)
    returning id into v_request_id;
    v_pending_cols := array(select jsonb_object_keys(v_pending));
  end if;

  v_status := case when v_pending <> '{}'::jsonb then 'PENDING'
                   when v_direct <> '{}'::jsonb then 'APPLIED'
                   else 'BASIC_APPLIED' end;
  return jsonb_build_object(
    'status', v_status,
    'request_id', v_request_id,
    'applied_columns', to_jsonb(v_applied_cols),
    'pending_columns', to_jsonb(v_pending_cols)
  );
end;
$$;

-- 8. decide locks the package before the request.
create or replace function public.decide_package_change(
  p_request_id uuid,
  p_approve boolean,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_agency uuid := public.current_agency_id();
  v_actor uuid := auth.uid();
  v_actor_name text;
  v_req public.package_change_requests;
  v_pkg public.packages;
  v_package_id uuid;
  v_note text := btrim(coalesce(p_note, ''));
  v_key text;
  v_content jsonb := '{}'::jsonb;
  v_version public.package_versions;
begin
  if not coalesce(public.staff_role_in('ADMIN', 'OPERATIONS'), false)
     or not coalesce(public.has_package_capability('approvePackageChanges'), false) then
    raise exception 'Your role cannot approve package changes.' using errcode = '42501';
  end if;
  if v_agency is null then
    raise exception 'Your session has no active agency.' using errcode = '28000';
  end if;
  if p_approve is null then
    raise exception 'The decision is missing.' using errcode = '22023';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'The note is too long.' using errcode = '22023';
  end if;
  if not p_approve and char_length(v_note) < 1 then
    raise exception 'A note is required when a change is rejected.' using errcode = '22023';
  end if;

  -- Lock order is package, then request, the same as submit_package_change; the other order can deadlock.
  select package_id into v_package_id from public.package_change_requests where id = p_request_id and agency_id = v_agency;
  select * into v_pkg from public.packages where id = v_package_id and agency_id = v_agency for update;
  select * into v_req from public.package_change_requests where id = p_request_id and agency_id = v_agency for update;
  if not found then
    raise exception 'That change request no longer exists.' using errcode = 'P0002';
  end if;
  if v_req.status <> 'PENDING' then
    raise exception 'This change is no longer waiting for approval.' using errcode = '22023';
  end if;
  if v_req.expires_at <= now() then
    update public.package_change_requests set status = 'EXPIRED' where id = v_req.id;
    return jsonb_build_object('status', 'EXPIRED', 'request_id', v_req.id);
  end if;
  if v_req.requested_by is not distinct from v_actor then
    raise exception 'You cannot approve your own change.' using errcode = '42501';
  end if;

  select full_name into v_actor_name from public.staff_profiles where id = v_actor;

  if not p_approve then
    update public.package_change_requests
       set status = 'REJECTED', decided_by = v_actor, decided_by_name = coalesce(v_actor_name, 'Staff'), decision_note = v_note, decided_at = now()
     where id = v_req.id;
    return jsonb_build_object('status', 'REJECTED', 'request_id', v_req.id);
  end if;

  if v_pkg.id is null then
    raise exception 'That package no longer exists.' using errcode = 'P0002';
  end if;
  if v_pkg.status not in ('Open for Sale', 'Sales Closed') then
    raise exception 'This package is % — that is not a valid starting point for this action.', v_pkg.status using errcode = '22023';
  end if;

  -- Every changed column must still hold the value the request was made against.
  for v_key in select jsonb_object_keys(v_req.changes) loop
    if coalesce(to_jsonb(v_pkg) -> v_key, 'null'::jsonb) is distinct from (v_req.changes -> v_key -> 'old') then
      raise exception 'This package changed since the request was made. Ask for the change to be submitted again.' using errcode = '40001';
    end if;
    v_content := v_content || jsonb_build_object(v_key, v_req.changes -> v_key -> 'new');
  end loop;

  perform public.packages_apply_content(v_req.package_id, v_content);
  if v_pkg.status = 'Open for Sale' then
    v_version := public.packages_record_version(v_req.package_id);
  end if;

  update public.package_change_requests
     set status = 'APPROVED', decided_by = v_actor, decided_by_name = coalesce(v_actor_name, 'Staff'), decision_note = nullif(v_note, ''),
         decided_at = now(), applied_version_id = v_version.id
   where id = v_req.id;

  insert into public.package_activity_logs
    (package_id, agency_id, actor_id, actor_name_snapshot, action_type, before_status, after_status, reason, message)
  values
    (v_req.package_id, v_agency, v_actor, coalesce(v_actor_name, 'Staff'), 'CHANGE_APPLIED', v_pkg.status, v_pkg.status, v_req.reason,
     'Approved a change requested by ' || v_req.requested_by_name || ': ' || (select string_agg(k, ', ' order by k) from jsonb_object_keys(v_req.changes) as k) || '.');

  return jsonb_build_object('status', 'APPROVED', 'request_id', v_req.id, 'version_id', v_version.id);
end;
$$;

-- 9. Foreign keys without an index.
create index if not exists package_change_requests_applied_version_idx on public.package_change_requests (applied_version_id);
create index if not exists packages_published_version_idx on public.packages (published_version_id);

-- 10. Size limits for writes that do not go through the application's validation. Each is several times the limit in lib/validations/packages.ts.
alter table public.packages drop constraint if exists packages_text_size_check;
alter table public.packages add constraint packages_text_size_check check (
    char_length(title) <= 1000
    and char_length(branch) <= 1000
    and char_length(duration) <= 1000
    and char_length(seat_hold_expiry) <= 1000
    and char_length(default_group_status) <= 1000
    and char_length(transport_type) <= 1000
    and char_length(makkah_accommodation_standard) <= 1000
    and char_length(makkah_target_distance) <= 1000
    and char_length(makkah_meal_plan) <= 1000
    and char_length(makkah_hotel) <= 1000
    and char_length(makkah_exact_display_name) <= 1000
    and char_length(madinah_accommodation_standard) <= 1000
    and char_length(madinah_target_distance) <= 1000
    and char_length(madinah_meal_plan) <= 1000
    and char_length(madinah_hotel) <= 1000
    and char_length(madinah_exact_display_name) <= 1000
    and char_length(internal_code) <= 256
    and char_length(makkah_customer_wording) <= 10000
    and char_length(madinah_customer_wording) <= 10000
    and char_length(seat_reservation_rule) <= 10000
    and char_length(description) <= 25000
    and char_length(payment_terms) <= 25000
    and char_length(cancellation_policy) <= 25000
    and char_length(late_payment_policy) <= 25000
    and char_length(price_change_disclaimer) <= 25000
) not valid;

alter table public.packages drop constraint if exists packages_json_size_check;
alter table public.packages add constraint packages_json_size_check check (
    octet_length(itinerary::text) <= 8388608
    and octet_length(payment_milestones::text) <= 2097152
    and octet_length(transport_requirements::text) <= 2097152
    and octet_length(document_requirements::text) <= 2097152
    and octet_length(group_readiness_checklist::text) <= 2097152
    and octet_length(included_services::text) <= 2097152
    and octet_length(inclusions::text) <= 2097152
    and octet_length(exclusions::text) <= 2097152
    and octet_length(makkah_occupancies::text) <= 2097152
    and octet_length(madinah_occupancies::text) <= 2097152
    and octet_length(selected_communication_templates::text) <= 2097152
) not valid;

notify pgrst, 'reload schema';
