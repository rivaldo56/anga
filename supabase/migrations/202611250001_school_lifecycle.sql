-- Secure School DNA maintenance and logo lifecycle support.

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('school-assets','school-assets',false,5242880,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create or replace function public.update_school_dna(target_school_id uuid, school_input jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_school_manager(target_school_id) then raise exception 'Not authorised' using errcode='42501'; end if;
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
  then raise exception 'Invalid school input' using errcode='22023'; end if;
  update public.schools set
    name=school_input->>'name', slug=school_input->>'slug', description=coalesce(school_input->>'description',''),
    brand_profile=school_input->'brand_profile', contact_information=school_input->'contact_information',
    education_profile=school_input->'education_profile', updated_at=now()
  where id=target_school_id;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id,metadata)
  values(target_school_id,auth.uid(),'school.dna_updated','school',target_school_id::text,jsonb_build_object('name',school_input->>'name'));
end; $$;
revoke all on function public.update_school_dna(uuid,jsonb) from public;
grant execute on function public.update_school_dna(uuid,jsonb) to authenticated;

create or replace function public.delete_school(target_school_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_school_manager(target_school_id) then raise exception 'Not authorised' using errcode='42501'; end if;
  delete from public.schools where id=target_school_id;
end; $$;
revoke all on function public.delete_school(uuid) from public;
grant execute on function public.delete_school(uuid) to authenticated;

drop policy if exists "school_brand_objects_insert" on storage.objects;
create policy "school_brand_objects_insert" on storage.objects for insert to authenticated
with check (bucket_id='school-assets' and exists(select 1 from public.school_members m where m.user_id=auth.uid() and m.role in ('operator','school_admin') and m.school_id::text=(storage.foldername(name))[1]));

drop policy if exists "school_brand_objects_read" on storage.objects;
create policy "school_brand_objects_read" on storage.objects for select to authenticated
using (bucket_id='school-assets' and exists(select 1 from public.school_members m where m.user_id=auth.uid() and m.school_id::text=(storage.foldername(name))[1]));

drop policy if exists "school_brand_objects_update" on storage.objects;
create policy "school_brand_objects_update" on storage.objects for update to authenticated
using (bucket_id='school-assets' and exists(select 1 from public.school_members m where m.user_id=auth.uid() and m.role in ('operator','school_admin') and m.school_id::text=(storage.foldername(name))[1]))
with check (bucket_id='school-assets' and exists(select 1 from public.school_members m where m.user_id=auth.uid() and m.role in ('operator','school_admin') and m.school_id::text=(storage.foldername(name))[1]));

drop policy if exists "school_brand_objects_delete" on storage.objects;
create policy "school_brand_objects_delete" on storage.objects for delete to authenticated
using (bucket_id='school-assets' and exists(select 1 from public.school_members m where m.user_id=auth.uid() and m.role in ('operator','school_admin') and m.school_id::text=(storage.foldername(name))[1]));

grant insert, update, delete on public.school_assets to authenticated;

drop policy if exists "assets_delete_by_managers" on public.school_assets;
create policy "assets_delete_by_managers" on public.school_assets for delete to authenticated
using (exists(select 1 from public.school_members m where m.school_id=school_assets.school_id and m.user_id=auth.uid() and m.role in ('operator','school_admin')));
