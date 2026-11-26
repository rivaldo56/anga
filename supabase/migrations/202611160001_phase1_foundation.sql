create extension if not exists pgcrypto;

create type public.app_role as enum ('operator', 'school_admin', 'viewer');
create type public.school_status as enum ('active', 'inactive', 'archived');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  global_role public.app_role not null default 'viewer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text not null default '',
  logo_url text,
  brand_profile jsonb not null default '{}'::jsonb,
  contact_information jsonb not null default '{}'::jsonb,
  education_profile jsonb not null default '{}'::jsonb,
  status public.school_status not null default 'active',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.school_members (
  id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade, role public.app_role not null,
  created_at timestamptz not null default now(), unique(school_id, user_id)
);

create table public.school_assets (
  id uuid primary key default gen_random_uuid(), school_id uuid not null references public.schools(id) on delete cascade,
  storage_path text not null unique, media_type text not null, purpose text not null, uploaded_by uuid not null references public.profiles(id),
  metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);

create table public.audit_events (
  id bigint generated always as identity primary key, school_id uuid references public.schools(id) on delete cascade,
  actor_id uuid not null references public.profiles(id), action text not null, entity_type text not null, entity_id text not null,
  metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);

create index school_members_user_id_idx on public.school_members(user_id);
create index school_members_school_id_idx on public.school_members(school_id);
create index audit_events_school_created_idx on public.audit_events(school_id, created_at desc);

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id,email,full_name,global_role)
  values(new.id, coalesce(new.email,''), coalesce(new.raw_user_meta_data->>'full_name',''),
    case when new.raw_app_meta_data->>'app_role' = 'operator' then 'operator'::public.app_role else 'viewer'::public.app_role end);
  return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.schools enable row level security;
alter table public.school_members enable row level security;
alter table public.school_assets enable row level security;
alter table public.audit_events enable row level security;

create policy "profiles_read_self" on public.profiles for select using (id = auth.uid());
create policy "members_read_own" on public.school_members for select using (user_id = auth.uid());
create policy "schools_read_by_membership" on public.schools for select using (exists(select 1 from public.school_members m where m.school_id = schools.id and m.user_id = auth.uid()));
create policy "schools_update_by_managers" on public.schools for update using (exists(select 1 from public.school_members m where m.school_id = schools.id and m.user_id = auth.uid() and m.role in ('operator','school_admin')));
create policy "assets_read_by_membership" on public.school_assets for select using (exists(select 1 from public.school_members m where m.school_id = school_assets.school_id and m.user_id = auth.uid()));
create policy "assets_write_by_managers" on public.school_assets for insert with check (uploaded_by = auth.uid() and exists(select 1 from public.school_members m where m.school_id = school_assets.school_id and m.user_id = auth.uid() and m.role in ('operator','school_admin')));
create policy "audit_read_by_membership" on public.audit_events for select using (exists(select 1 from public.school_members m where m.school_id = audit_events.school_id and m.user_id = auth.uid()));

create or replace function public.create_school_with_owner(school_input jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare new_id uuid; caller_role public.app_role;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select global_role into caller_role from public.profiles where id = auth.uid();
  if caller_role <> 'operator' then raise exception 'Only operators can create schools' using errcode = '42501'; end if;
  if jsonb_typeof(school_input) <> 'object'
    or jsonb_typeof(school_input->'brand_profile') <> 'object'
    or jsonb_typeof(school_input->'contact_information') <> 'object'
    or jsonb_typeof(school_input->'education_profile') <> 'object'
    or char_length(coalesce(school_input->>'name','')) not between 2 and 120
    or coalesce(school_input->>'slug','') !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
    or char_length(coalesce(school_input->>'description','')) > 1000
    or coalesce(school_input->'brand_profile'->>'primaryColour','') !~ '^#[0-9A-Fa-f]{6}$'
    or coalesce(school_input->'brand_profile'->>'secondaryColour','') !~ '^#[0-9A-Fa-f]{6}$'
    or lower(school_input->'brand_profile'->>'primaryColour') = lower(school_input->'brand_profile'->>'secondaryColour')
    or char_length(coalesce(school_input->'brand_profile'->>'communicationTone','')) not between 2 and 500
    or char_length(coalesce(school_input->'brand_profile'->>'targetParentDemographic','')) not between 2 and 1000
  then raise exception 'Invalid school input' using errcode = '22023'; end if;
  insert into public.schools(name,slug,description,logo_url,brand_profile,contact_information,education_profile,created_by)
  values(school_input->>'name',school_input->>'slug',coalesce(school_input->>'description',''),nullif(school_input->>'logo_url',''),coalesce(school_input->'brand_profile','{}'),coalesce(school_input->'contact_information','{}'),coalesce(school_input->'education_profile','{}'),auth.uid()) returning id into new_id;
  insert into public.school_members(school_id,user_id,role) values(new_id,auth.uid(),'operator');
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id,metadata) values(new_id,auth.uid(),'school.created','school',new_id::text,jsonb_build_object('name',school_input->>'name'));
  return new_id;
end; $$;
revoke all on function public.create_school_with_owner(jsonb) from public;
grant execute on function public.create_school_with_owner(jsonb) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('school-assets','school-assets',false,5242880,array['image/png','image/jpeg','image/webp']) on conflict(id) do nothing;
create policy "school_asset_objects_read" on storage.objects for select to authenticated using (bucket_id='school-assets' and exists(select 1 from public.school_members m where m.user_id=auth.uid() and m.school_id::text=(storage.foldername(name))[1]));
create policy "school_brand_objects_insert" on storage.objects for insert to authenticated with check (bucket_id='school-assets' and (storage.foldername(name))[2]='brand' and exists(select 1 from public.school_members m where m.user_id=auth.uid() and m.role in ('operator','school_admin') and m.school_id::text=(storage.foldername(name))[1]));
