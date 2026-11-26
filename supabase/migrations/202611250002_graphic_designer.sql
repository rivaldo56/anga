-- School-scoped persistence and audited state changes for the Graphic Designer.

alter table public.school_assets
  add constraint school_assets_id_school_path_unique unique (id, school_id, storage_path);

create table public.graphic_design_projects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 120),
  deliverable text not null check (deliverable in ('instagram_square','instagram_portrait','story','landscape_banner','a4_flyer')),
  generation_mode text not null default 'builtin' check (generation_mode in ('builtin','provider')),
  brief text not null check (char_length(brief) between 10 and 4000),
  copy_text text not null default '' check (char_length(copy_text) <= 2000),
  school_dna_snapshot jsonb not null check (jsonb_typeof(school_dna_snapshot) = 'object' and pg_column_size(school_dna_snapshot) <= 32768),
  design_plan jsonb check (design_plan is null or (jsonb_typeof(design_plan) = 'object' and pg_column_size(design_plan) <= 32768)),
  canvas_state jsonb check (canvas_state is null or (jsonb_typeof(canvas_state) = 'object' and pg_column_size(canvas_state) <= 131072)),
  provider_session_id text check (provider_session_id is null or char_length(provider_session_id) between 1 and 240),
  provider_plan_job_id text check (provider_plan_job_id is null or char_length(provider_plan_job_id) between 1 and 240),
  plan_provider text check (plan_provider is null or char_length(plan_provider) between 1 and 120),
  plan_model text check (plan_model is null or char_length(plan_model) between 1 and 160),
  plan_error_code text check (plan_error_code is null or char_length(plan_error_code) between 1 and 80),
  status text not null default 'draft' check (status in ('draft','planning','planned','approved','generating','review','completed','failed','cancelled','archived')),
  created_by uuid not null references public.profiles(id),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  approved_asset_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (id, school_id),
  check ((approved_by is null and approved_at is null) or (approved_by is not null and approved_at is not null)),
  check (status in ('draft','planning','cancelled','archived') or design_plan is not null)
);

create table public.graphic_design_jobs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  project_id uuid not null,
  kind text not null check (kind in ('generate','refine','regenerate')),
  status text not null default 'queued' check (status in ('queued','running','completed','failed')),
  request_payload jsonb not null default '{}'::jsonb check (jsonb_typeof(request_payload) = 'object' and pg_column_size(request_payload) <= 32768),
  result_payload jsonb check (result_payload is null or (jsonb_typeof(result_payload) = 'object' and pg_column_size(result_payload) <= 65536)),
  provider text check (provider is null or char_length(provider) between 1 and 120),
  model text check (model is null or char_length(model) between 1 and 160),
  provider_job_id text check (provider_job_id is null or char_length(provider_job_id) between 1 and 240),
  error_code text check (error_code is null or char_length(error_code) between 1 and 80),
  requested_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  foreign key (project_id, school_id) references public.graphic_design_projects(id, school_id) on delete cascade,
  unique (id, project_id, school_id),
  check ((status in ('completed','failed')) = (completed_at is not null)),
  check (status <> 'completed' or result_payload is not null)
);

create table public.graphic_design_assets (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  project_id uuid not null,
  job_id uuid not null,
  school_asset_id uuid not null,
  storage_path text not null check (
    char_length(storage_path) between char_length(school_id::text || '/designs/outputs/') + 1 and 280
    and storage_path like school_id::text || '/designs/outputs/%'
    and storage_path !~ '(^|/)\.\.?(/|$)'
  ),
  provider_asset_id text check (provider_asset_id is null or char_length(provider_asset_id) between 1 and 240),
  media_type text not null check (media_type in ('image/png','image/jpeg','image/webp')),
  width integer not null check (width between 1 and 8192),
  height integer not null check (height between 1 and 8192),
  byte_size bigint not null check (byte_size between 1 and 5242880),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object' and pg_column_size(metadata) <= 16384),
  created_at timestamptz not null default now(),
  foreign key (project_id, school_id) references public.graphic_design_projects(id, school_id) on delete cascade,
  foreign key (job_id, project_id, school_id) references public.graphic_design_jobs(id, project_id, school_id) on delete cascade,
  foreign key (school_asset_id, school_id, storage_path) references public.school_assets(id, school_id, storage_path),
  unique (school_asset_id),
  unique (school_id, storage_path)
);

alter table public.graphic_design_projects
  add constraint graphic_design_projects_approved_asset_fk foreign key (approved_asset_id) references public.graphic_design_assets(id) on delete set null;

create index graphic_design_projects_school_created_idx on public.graphic_design_projects(school_id, created_at desc);
create index graphic_design_jobs_project_created_idx on public.graphic_design_jobs(project_id, created_at desc);
create unique index graphic_design_jobs_one_active_idx on public.graphic_design_jobs(project_id) where status in ('queued','running');
create index graphic_design_assets_project_created_idx on public.graphic_design_assets(project_id, created_at desc);
create unique index graphic_design_assets_provider_job_unique_idx on public.graphic_design_assets(job_id, provider_asset_id) where provider_asset_id is not null;

alter table public.graphic_design_projects enable row level security;
alter table public.graphic_design_jobs enable row level security;
alter table public.graphic_design_assets enable row level security;

create policy "graphic_design_projects_read_by_members" on public.graphic_design_projects for select to authenticated
using (exists(select 1 from public.school_members m where m.school_id=graphic_design_projects.school_id and m.user_id=auth.uid()));

create policy "graphic_design_jobs_read_by_members" on public.graphic_design_jobs for select to authenticated
using (exists(select 1 from public.school_members m where m.school_id=graphic_design_jobs.school_id and m.user_id=auth.uid()));

create policy "graphic_design_assets_read_by_members" on public.graphic_design_assets for select to authenticated
using (exists(select 1 from public.school_members m where m.school_id=graphic_design_assets.school_id and m.user_id=auth.uid()));

create or replace function public.create_graphic_design_project(project_input jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare new_id uuid; target_school uuid := nullif(project_input->>'school_id','')::uuid;
begin
  if not public.is_school_manager(target_school) then raise exception 'Not authorised' using errcode='42501'; end if;
  if jsonb_typeof(project_input) is distinct from 'object'
    or pg_column_size(project_input)>65536
    or char_length(coalesce(project_input->>'title','')) not between 2 and 120
    or coalesce(project_input->>'deliverable','') not in ('instagram_square','instagram_portrait','story','landscape_banner','a4_flyer')
    or coalesce(project_input->>'generation_mode','') not in ('builtin','provider')
    or char_length(coalesce(project_input->>'brief','')) not between 10 and 4000
    or char_length(coalesce(project_input->>'copy_text',''))>2000
    or jsonb_typeof(project_input->'school_dna_snapshot') is distinct from 'object'
    or pg_column_size(project_input->'school_dna_snapshot')>32768
  then raise exception 'Invalid design project' using errcode='22023'; end if;
  insert into public.graphic_design_projects(school_id,title,deliverable,generation_mode,brief,copy_text,school_dna_snapshot,created_by)
  values(target_school,project_input->>'title',project_input->>'deliverable',project_input->>'generation_mode',project_input->>'brief',coalesce(project_input->>'copy_text',''),project_input->'school_dna_snapshot',auth.uid())
  returning id into new_id;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id,metadata)
  values(target_school,auth.uid(),'graphic_design.created','graphic_design_project',new_id::text,jsonb_build_object('deliverable',project_input->>'deliverable'));
  return new_id;
end; $$;
revoke all on function public.create_graphic_design_project(jsonb) from public;
grant execute on function public.create_graphic_design_project(jsonb) to authenticated;

create or replace function public.propose_graphic_design_plan(target_project_id uuid, plan jsonb, provider_name text, model_name text, actor_user_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare target_school uuid;
begin
  select school_id into target_school from public.graphic_design_projects where id=target_project_id and status='planning' for update;
  if target_school is null or not exists(select 1 from public.school_members m where m.school_id=target_school and m.user_id=actor_user_id and m.role in ('operator','school_admin')) then raise exception 'Not authorised' using errcode='42501'; end if;
  if jsonb_typeof(plan) is distinct from 'object' or pg_column_size(plan)>32768 or char_length(coalesce(provider_name,'')) not between 1 and 120 or char_length(coalesce(model_name,'')) not between 1 and 160 then raise exception 'Invalid design plan' using errcode='22023'; end if;
  update public.graphic_design_projects set design_plan=plan,plan_provider=provider_name,plan_model=model_name,plan_error_code=null,status='planned',updated_at=now() where id=target_project_id;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id,metadata)
  values(target_school,actor_user_id,'graphic_design.plan_proposed','graphic_design_project',target_project_id::text,jsonb_build_object('provider',provider_name,'model',model_name));
end; $$;
revoke all on function public.propose_graphic_design_plan(uuid,jsonb,text,text,uuid) from public;
grant execute on function public.propose_graphic_design_plan(uuid,jsonb,text,text,uuid) to service_role;

create or replace function public.propose_builtin_graphic_design_plan(target_project_id uuid, plan jsonb, actor_user_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare target_school uuid;
begin
  select school_id into target_school from public.graphic_design_projects where id=target_project_id and status='draft' and generation_mode='builtin' for update;
  if target_school is null or not exists(select 1 from public.school_members m where m.school_id=target_school and m.user_id=actor_user_id and m.role in ('operator','school_admin')) then raise exception 'Not authorised' using errcode='42501'; end if;
  if jsonb_typeof(plan) is distinct from 'object' or pg_column_size(plan)>32768 then raise exception 'Invalid design plan' using errcode='22023'; end if;
  update public.graphic_design_projects set design_plan=plan,plan_provider='builtin',plan_model='browser_canvas',plan_error_code=null,status='planned',updated_at=now() where id=target_project_id;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id,metadata)
  values(target_school,actor_user_id,'graphic_design.builtin_plan_proposed','graphic_design_project',target_project_id::text,'{"credits":0}'::jsonb);
end; $$;
revoke all on function public.propose_builtin_graphic_design_plan(uuid,jsonb,uuid) from public;
grant execute on function public.propose_builtin_graphic_design_plan(uuid,jsonb,uuid) to service_role;

create or replace function public.start_graphic_design_plan(target_project_id uuid, remote_session_id text, remote_job_id text, actor_user_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare target_school uuid;
begin
  select school_id into target_school from public.graphic_design_projects where id=target_project_id and status='draft' and generation_mode='provider' for update;
  if target_school is null or not exists(select 1 from public.school_members m where m.school_id=target_school and m.user_id=actor_user_id and m.role in ('operator','school_admin')) then raise exception 'Not authorised' using errcode='42501'; end if;
  if char_length(coalesce(remote_session_id,'')) not between 1 and 240 or char_length(coalesce(remote_job_id,'')) not between 1 and 240 then raise exception 'Invalid provider plan job' using errcode='22023'; end if;
  update public.graphic_design_projects set provider_session_id=remote_session_id,provider_plan_job_id=remote_job_id,plan_error_code=null,status='planning',updated_at=now() where id=target_project_id;
end; $$;
revoke all on function public.start_graphic_design_plan(uuid,text,text,uuid) from public;
grant execute on function public.start_graphic_design_plan(uuid,text,text,uuid) to service_role;

create or replace function public.fail_graphic_design_plan(target_project_id uuid, safe_error_code text, actor_user_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare target_school uuid;
begin
  select school_id into target_school from public.graphic_design_projects where id=target_project_id and status='planning' for update;
  if target_school is null or not exists(select 1 from public.school_members m where m.school_id=target_school and m.user_id=actor_user_id and m.role in ('operator','school_admin')) then raise exception 'Not authorised' using errcode='42501'; end if;
  if char_length(coalesce(safe_error_code,'')) not between 1 and 80 then raise exception 'Invalid error code' using errcode='22023'; end if;
  update public.graphic_design_projects set status='draft',provider_session_id=null,provider_plan_job_id=null,plan_error_code=safe_error_code,updated_at=now() where id=target_project_id;
end; $$;
revoke all on function public.fail_graphic_design_plan(uuid,text,uuid) from public;
grant execute on function public.fail_graphic_design_plan(uuid,text,uuid) to service_role;

create or replace function public.approve_graphic_design_plan(target_project_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare target_school uuid;
begin
  select school_id into target_school from public.graphic_design_projects where id=target_project_id and status='planned' for update;
  if target_school is null or not public.is_school_manager(target_school) then raise exception 'Not authorised' using errcode='42501'; end if;
  update public.graphic_design_projects set status='approved',approved_by=auth.uid(),approved_at=now(),updated_at=now() where id=target_project_id;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id)
  values(target_school,auth.uid(),'graphic_design.approved','graphic_design_project',target_project_id::text);
end; $$;
revoke all on function public.approve_graphic_design_plan(uuid) from public;
grant execute on function public.approve_graphic_design_plan(uuid) to authenticated;

create or replace function public.approve_builtin_graphic_design_project(target_project_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare target_school uuid; new_job_id uuid;
begin
  select school_id into target_school from public.graphic_design_projects where id=target_project_id and status='planned' and plan_provider='builtin' for update;
  if target_school is null or not public.is_school_manager(target_school) then raise exception 'Not authorised' using errcode='42501'; end if;
  update public.graphic_design_projects set status='review',approved_by=auth.uid(),approved_at=now(),updated_at=now() where id=target_project_id;
  insert into public.graphic_design_jobs(school_id,project_id,kind,status,request_payload,result_payload,provider,model,requested_by,started_at,completed_at)
  values(target_school,target_project_id,'generate','completed','{}'::jsonb,'{"credits":0,"mode":"builtin"}'::jsonb,'builtin','browser_canvas',auth.uid(),now(),now())
  returning id into new_job_id;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id,metadata)
  values(target_school,auth.uid(),'graphic_design.builtin_approved','graphic_design_project',target_project_id::text,jsonb_build_object('credits',0,'job_id',new_job_id));
end; $$;
revoke all on function public.approve_builtin_graphic_design_project(uuid) from public;
grant execute on function public.approve_builtin_graphic_design_project(uuid) to authenticated;

create or replace function public.save_graphic_design_canvas(target_project_id uuid, state jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare target_school uuid;
begin
  select school_id into target_school from public.graphic_design_projects where id=target_project_id and status in ('review','completed') for update;
  if target_school is null or not public.is_school_manager(target_school) then raise exception 'Not authorised' using errcode='42501'; end if;
  if jsonb_typeof(state) is distinct from 'object' or pg_column_size(state)>131072 then raise exception 'Invalid canvas state' using errcode='22023'; end if;
  update public.graphic_design_projects set canvas_state=state,updated_at=now() where id=target_project_id;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id)
  values(target_school,auth.uid(),'graphic_design.canvas_saved','graphic_design_project',target_project_id::text);
end; $$;
revoke all on function public.save_graphic_design_canvas(uuid,jsonb) from public;
grant execute on function public.save_graphic_design_canvas(uuid,jsonb) to authenticated;

create or replace function public.approve_graphic_design_asset(target_project_id uuid, target_asset_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare target_school uuid;
begin
  select school_id into target_school from public.graphic_design_projects where id=target_project_id and status in ('review','completed') for update;
  if target_school is null or not public.is_school_manager(target_school) then raise exception 'Not authorised' using errcode='42501'; end if;
  if not exists(select 1 from public.graphic_design_assets where id=target_asset_id and project_id=target_project_id and school_id=target_school) then raise exception 'Design asset not found' using errcode='22023'; end if;
  update public.graphic_design_projects set approved_asset_id=target_asset_id,status='completed',updated_at=now() where id=target_project_id;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id,metadata)
  values(target_school,auth.uid(),'graphic_design.asset_approved','graphic_design_asset',target_asset_id::text,jsonb_build_object('project_id',target_project_id));
end; $$;
revoke all on function public.approve_graphic_design_asset(uuid,uuid) from public;
grant execute on function public.approve_graphic_design_asset(uuid,uuid) to authenticated;

create or replace function public.approve_and_request_graphic_design_job(target_project_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare new_id uuid; target_school uuid;
begin
  select school_id into target_school from public.graphic_design_projects where id=target_project_id and status='planned' and archived_at is null for update;
  if target_school is null or not public.is_school_manager(target_school) then raise exception 'Not authorised' using errcode='42501'; end if;
  insert into public.graphic_design_jobs(school_id,project_id,kind,request_payload,requested_by)
  values(target_school,target_project_id,'generate','{}'::jsonb,auth.uid()) returning id into new_id;
  update public.graphic_design_projects set status='generating',approved_by=auth.uid(),approved_at=now(),updated_at=now() where id=target_project_id;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id,metadata)
  values(target_school,auth.uid(),'graphic_design.approved_and_requested','graphic_design_job',new_id::text,jsonb_build_object('project_id',target_project_id,'kind','generate'));
  return new_id;
end; $$;
revoke all on function public.approve_and_request_graphic_design_job(uuid) from public;
grant execute on function public.approve_and_request_graphic_design_job(uuid) to authenticated;

create or replace function public.request_graphic_design_job(target_project_id uuid, job_kind text, payload jsonb default '{}'::jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare new_id uuid; target_school uuid; project_status text;
begin
  select school_id,status into target_school,project_status from public.graphic_design_projects where id=target_project_id and archived_at is null for update;
  if target_school is null or not public.is_school_manager(target_school) then raise exception 'Not authorised' using errcode='42501'; end if;
  if job_kind not in ('generate','refine','regenerate')
    or jsonb_typeof(payload) is distinct from 'object' or pg_column_size(payload)>32768
    or (job_kind='generate' and project_status<>'approved')
    or (job_kind in ('refine','regenerate') and project_status not in ('review','completed','failed'))
  then raise exception 'Invalid design job' using errcode='22023'; end if;
  insert into public.graphic_design_jobs(school_id,project_id,kind,request_payload,requested_by)
  values(target_school,target_project_id,job_kind,payload,auth.uid()) returning id into new_id;
  update public.graphic_design_projects set status='generating',updated_at=now() where id=target_project_id;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id,metadata)
  values(target_school,auth.uid(),'graphic_design.job_requested','graphic_design_job',new_id::text,jsonb_build_object('project_id',target_project_id,'kind',job_kind));
  return new_id;
end; $$;
revoke all on function public.request_graphic_design_job(uuid,text,jsonb) from public;
grant execute on function public.request_graphic_design_job(uuid,text,jsonb) to authenticated;

create or replace function public.start_graphic_design_job(target_job_id uuid, remote_job_id text, provider_name text, model_name text, actor_user_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare target_school uuid;
begin
  select school_id into target_school from public.graphic_design_jobs where id=target_job_id and status='queued' for update;
  if target_school is null or not exists(select 1 from public.school_members m where m.school_id=target_school and m.user_id=actor_user_id and m.role in ('operator','school_admin')) then raise exception 'Not authorised' using errcode='42501'; end if;
  if char_length(coalesce(remote_job_id,'')) not between 1 and 240 or char_length(coalesce(provider_name,'')) not between 1 and 120 or char_length(coalesce(model_name,'')) not between 1 and 160 then raise exception 'Invalid provider job' using errcode='22023'; end if;
  update public.graphic_design_jobs set status='running',provider_job_id=remote_job_id,provider=provider_name,model=model_name,started_at=now() where id=target_job_id;
end; $$;
revoke all on function public.start_graphic_design_job(uuid,text,text,text,uuid) from public;
grant execute on function public.start_graphic_design_job(uuid,text,text,text,uuid) to service_role;

create or replace function public.record_graphic_design_asset(target_job_id uuid, target_school_asset_id uuid, target_storage_path text, asset_input jsonb, actor_user_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare new_id uuid; target_school uuid; target_project uuid;
begin
  select school_id,project_id into target_school,target_project from public.graphic_design_jobs where id=target_job_id and status in ('running','completed') for update;
  if target_school is null or not exists(select 1 from public.school_members m where m.school_id=target_school and m.user_id=actor_user_id and m.role in ('operator','school_admin')) then raise exception 'Not authorised' using errcode='42501'; end if;
  if jsonb_typeof(asset_input) is distinct from 'object' or pg_column_size(asset_input)>16384
    or coalesce(asset_input->>'media_type','') not in ('image/png','image/jpeg','image/webp')
    or coalesce(asset_input->>'width','') !~ '^[1-9][0-9]*$' or (asset_input->>'width')::numeric>8192
    or coalesce(asset_input->>'height','') !~ '^[1-9][0-9]*$' or (asset_input->>'height')::numeric>8192
    or coalesce(asset_input->>'byte_size','') !~ '^[1-9][0-9]*$' or (asset_input->>'byte_size')::numeric>5242880
    or coalesce(asset_input->>'sha256','') !~ '^[0-9a-f]{64}$'
    or jsonb_typeof(coalesce(asset_input->'metadata','{}'::jsonb)) is distinct from 'object'
    or pg_column_size(coalesce(asset_input->'metadata','{}'::jsonb))>16384
  then raise exception 'Invalid design asset' using errcode='22023'; end if;
  insert into public.graphic_design_assets(school_id,project_id,job_id,school_asset_id,storage_path,provider_asset_id,media_type,width,height,byte_size,sha256,metadata)
  values(target_school,target_project,target_job_id,target_school_asset_id,target_storage_path,nullif(asset_input->>'provider_asset_id',''),asset_input->>'media_type',(asset_input->>'width')::integer,(asset_input->>'height')::integer,(asset_input->>'byte_size')::bigint,asset_input->>'sha256',coalesce(asset_input->'metadata','{}'))
  returning id into new_id;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id,metadata)
  values(target_school,actor_user_id,'graphic_design.asset_imported','graphic_design_asset',new_id::text,jsonb_build_object('project_id',target_project,'job_id',target_job_id));
  return new_id;
end; $$;
revoke all on function public.record_graphic_design_asset(uuid,uuid,text,jsonb,uuid) from public;
grant execute on function public.record_graphic_design_asset(uuid,uuid,text,jsonb,uuid) to service_role;

create or replace function public.complete_graphic_design_job(target_job_id uuid, result jsonb, actor_user_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare target_school uuid; target_project uuid;
begin
  select school_id,project_id into target_school,target_project from public.graphic_design_jobs where id=target_job_id and status in ('queued','running') for update;
  if target_school is null or not exists(select 1 from public.school_members m where m.school_id=target_school and m.user_id=actor_user_id and m.role in ('operator','school_admin')) then raise exception 'Not authorised' using errcode='42501'; end if;
  if jsonb_typeof(result) is distinct from 'object' or pg_column_size(result)>65536 then raise exception 'Invalid design result' using errcode='22023'; end if;
  update public.graphic_design_jobs set status='completed',result_payload=result,completed_at=now() where id=target_job_id;
  update public.graphic_design_projects set status='review',updated_at=now() where id=target_project;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id,metadata)
  values(target_school,actor_user_id,'graphic_design.job_completed','graphic_design_job',target_job_id::text,jsonb_build_object('project_id',target_project));
end; $$;
revoke all on function public.complete_graphic_design_job(uuid,jsonb,uuid) from public;
grant execute on function public.complete_graphic_design_job(uuid,jsonb,uuid) to service_role;

create or replace function public.fail_graphic_design_job(target_job_id uuid, safe_error_code text, actor_user_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare target_school uuid; target_project uuid;
begin
  select school_id,project_id into target_school,target_project from public.graphic_design_jobs where id=target_job_id and status in ('queued','running') for update;
  if target_school is null or not exists(select 1 from public.school_members m where m.school_id=target_school and m.user_id=actor_user_id and m.role in ('operator','school_admin')) then raise exception 'Not authorised' using errcode='42501'; end if;
  if char_length(coalesce(safe_error_code,'')) not between 1 and 80 then raise exception 'Invalid error code' using errcode='22023'; end if;
  update public.graphic_design_jobs set status='failed',error_code=safe_error_code,completed_at=now() where id=target_job_id;
  update public.graphic_design_projects set status='failed',updated_at=now() where id=target_project;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id,metadata)
  values(target_school,actor_user_id,'graphic_design.job_failed','graphic_design_job',target_job_id::text,jsonb_build_object('project_id',target_project,'error_code',safe_error_code));
end; $$;
revoke all on function public.fail_graphic_design_job(uuid,text,uuid) from public;
grant execute on function public.fail_graphic_design_job(uuid,text,uuid) to service_role;

create or replace function public.archive_graphic_design_project(target_project_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare target_school uuid;
begin
  select school_id into target_school from public.graphic_design_projects where id=target_project_id and archived_at is null for update;
  if target_school is null or not public.is_school_manager(target_school) then raise exception 'Not authorised' using errcode='42501'; end if;
  if exists(select 1 from public.graphic_design_jobs where project_id=target_project_id and status in ('queued','running')) then raise exception 'Design generation is active' using errcode='55000'; end if;
  update public.graphic_design_projects set status='archived',archived_at=now(),updated_at=now() where id=target_project_id;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id)
  values(target_school,auth.uid(),'graphic_design.archived','graphic_design_project',target_project_id::text);
end; $$;
revoke all on function public.archive_graphic_design_project(uuid) from public;
grant execute on function public.archive_graphic_design_project(uuid) to authenticated;

-- Existing broad browser writes stay available for brand assets, but design outputs are service-role-only.
drop policy if exists "school_brand_objects_insert" on storage.objects;
create policy "school_brand_objects_insert" on storage.objects for insert to authenticated
with check (bucket_id='school-assets'
  and coalesce((storage.foldername(name))[2],'')<>'designs'
  and exists(select 1 from public.school_members m where m.user_id=auth.uid() and m.role in ('operator','school_admin') and m.school_id::text=(storage.foldername(name))[1]));

create policy "school_design_reference_objects_insert" on storage.objects for insert to authenticated
with check (bucket_id='school-assets'
  and (storage.foldername(name))[2]='designs'
  and (storage.foldername(name))[3]='references'
  and exists(select 1 from public.school_members m where m.user_id=auth.uid() and m.role in ('operator','school_admin') and m.school_id::text=(storage.foldername(name))[1]));

drop policy if exists "school_brand_objects_update" on storage.objects;
create policy "school_brand_objects_update" on storage.objects for update to authenticated
using (bucket_id='school-assets'
  and (coalesce((storage.foldername(name))[2],'')<>'designs' or (storage.foldername(name))[3]='references')
  and exists(select 1 from public.school_members m where m.user_id=auth.uid() and m.role in ('operator','school_admin') and m.school_id::text=(storage.foldername(name))[1]))
with check (bucket_id='school-assets'
  and (coalesce((storage.foldername(name))[2],'')<>'designs' or (storage.foldername(name))[3]='references')
  and exists(select 1 from public.school_members m where m.user_id=auth.uid() and m.role in ('operator','school_admin') and m.school_id::text=(storage.foldername(name))[1]));

drop policy if exists "school_brand_objects_delete" on storage.objects;
create policy "school_brand_objects_delete" on storage.objects for delete to authenticated
using (bucket_id='school-assets'
  and (coalesce((storage.foldername(name))[2],'')<>'designs' or (storage.foldername(name))[3]='references')
  and exists(select 1 from public.school_members m where m.user_id=auth.uid() and m.role in ('operator','school_admin') and m.school_id::text=(storage.foldername(name))[1]));

drop policy if exists "assets_delete_by_managers" on public.school_assets;
create policy "assets_delete_by_managers" on public.school_assets for delete to authenticated
using (storage_path not like school_id::text || '/designs/outputs/%'
  and exists(select 1 from public.school_members m where m.school_id=school_assets.school_id and m.user_id=auth.uid() and m.role in ('operator','school_admin')));

revoke all on public.graphic_design_projects, public.graphic_design_jobs, public.graphic_design_assets from anon, authenticated;
grant select on public.graphic_design_projects, public.graphic_design_jobs, public.graphic_design_assets to authenticated;
