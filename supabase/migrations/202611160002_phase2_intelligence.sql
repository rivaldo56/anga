create table public.trend_references (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  source_url text not null check (source_url ~ '^https?://'),
  canonical_url text not null check (canonical_url ~ '^https?://'),
  platform text not null check (platform in ('youtube','tiktok','instagram','facebook','web')),
  title text not null check (char_length(title) between 2 and 240),
  creator_name text not null default '' check (char_length(creator_name) <= 160),
  description text not null default '' check (char_length(description) <= 2000),
  thumbnail_url text,
  publication_date date,
  duration_seconds integer check (duration_seconds > 0),
  category text not null check (char_length(category) between 2 and 100),
  age_group text not null default '', content_format text not null default '', subject text not null default '', topic text not null default '',
  engagement_metrics jsonb not null default '{}'::jsonb check (jsonb_typeof(engagement_metrics) = 'object'),
  metadata_source text not null default 'manual' check (metadata_source in ('manual','api')),
  submitted_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), archived_at timestamptz,
  unique(id, school_id), unique(school_id, canonical_url)
);

create table public.trend_analyses (
  id uuid primary key default gen_random_uuid(), school_id uuid not null, trend_reference_id uuid not null,
  status text not null default 'pending' check (status in ('pending','completed','failed')),
  observed_evidence jsonb, ai_interpretation jsonb, risks jsonb, score_breakdown jsonb,
  opportunity_score numeric(5,1) check (opportunity_score between 0 and 100),
  provider text, model text, prompt_version text not null default 'phase2-v1', error_code text,
  requested_by uuid not null references public.profiles(id), created_at timestamptz not null default now(), completed_at timestamptz,
  unique(id, school_id),
  foreign key(trend_reference_id, school_id) references public.trend_references(id, school_id) on delete cascade,
  check ((status = 'completed' and observed_evidence is not null and ai_interpretation is not null and risks is not null and score_breakdown is not null and opportunity_score is not null and completed_at is not null) or status <> 'completed')
);

create table public.content_ideas (
  id uuid primary key default gen_random_uuid(), school_id uuid not null, trend_analysis_id uuid not null,
  generation_id uuid not null, concept_index smallint not null check (concept_index between 1 and 3),
  title text not null check (char_length(title) between 2 and 160), description text not null check (char_length(description) between 2 and 1200),
  concept_json jsonb not null check (jsonb_typeof(concept_json) = 'object'),
  status text not null default 'draft' check (status in ('draft','selected','archived')),
  created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key(trend_analysis_id, school_id) references public.trend_analyses(id, school_id) on delete cascade,
  unique(generation_id, concept_index)
);

create index trend_references_school_created_idx on public.trend_references(school_id, created_at desc);
create index trend_references_school_category_idx on public.trend_references(school_id, category);
create index trend_analyses_reference_created_idx on public.trend_analyses(trend_reference_id, created_at desc);
create index trend_analyses_school_status_idx on public.trend_analyses(school_id, status);
create unique index trend_analyses_one_pending_idx on public.trend_analyses(trend_reference_id) where status='pending';
create index content_ideas_school_created_idx on public.content_ideas(school_id, created_at desc);
create index content_ideas_analysis_idx on public.content_ideas(trend_analysis_id, concept_index);

alter table public.trend_references enable row level security;
alter table public.trend_analyses enable row level security;
alter table public.content_ideas enable row level security;

create policy "trend_references_read_by_members" on public.trend_references for select using (exists(select 1 from public.school_members m where m.school_id=trend_references.school_id and m.user_id=auth.uid()));
create policy "trend_analyses_read_by_members" on public.trend_analyses for select using (exists(select 1 from public.school_members m where m.school_id=trend_analyses.school_id and m.user_id=auth.uid()));
create policy "content_ideas_read_by_members" on public.content_ideas for select using (exists(select 1 from public.school_members m where m.school_id=content_ideas.school_id and m.user_id=auth.uid()));

create or replace function public.is_school_manager(target_school_id uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.school_members m where m.school_id=target_school_id and m.user_id=auth.uid() and m.role in ('operator','school_admin'));
$$;
revoke all on function public.is_school_manager(uuid) from public;
grant execute on function public.is_school_manager(uuid) to authenticated;

create or replace function public.create_trend_reference(reference_input jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare new_id uuid; target_school uuid := (reference_input->>'school_id')::uuid;
begin
  if not public.is_school_manager(target_school) then raise exception 'Not authorised' using errcode='42501'; end if;
  if jsonb_typeof(reference_input) <> 'object'
    or pg_column_size(reference_input) > 16384
    or coalesce(reference_input->>'source_url','') !~ '^https?://'
    or coalesce(reference_input->>'canonical_url','') !~ '^https?://'
    or (coalesce(reference_input->>'thumbnail_url','') <> '' and reference_input->>'thumbnail_url' !~ '^https?://')
    or coalesce(reference_input->>'platform','') not in ('youtube','tiktok','instagram','facebook','web')
    or char_length(coalesce(reference_input->>'title','')) not between 2 and 240
    or char_length(coalesce(reference_input->>'creator_name','')) > 160
    or char_length(coalesce(reference_input->>'description','')) > 2000
    or char_length(coalesce(reference_input->>'category','')) not between 2 and 100
    or char_length(coalesce(reference_input->>'age_group','')) > 80
    or char_length(coalesce(reference_input->>'content_format','')) > 100
    or char_length(coalesce(reference_input->>'subject','')) > 100
    or char_length(coalesce(reference_input->>'topic','')) > 160
    or (coalesce(reference_input->>'duration_seconds','') <> '' and (reference_input->>'duration_seconds' !~ '^[1-9][0-9]*$' or (reference_input->>'duration_seconds')::numeric > 86400))
    or jsonb_typeof(coalesce(reference_input->'engagement_metrics','{}'::jsonb)) <> 'object'
    or exists(select 1 from jsonb_each_text(coalesce(reference_input->'engagement_metrics','{}'::jsonb)) metric where metric.key not in ('views','likes','comments','shares') or metric.value !~ '^[0-9]+(?:\.[0-9]+)?$')
  then raise exception 'Invalid reference' using errcode='22023'; end if;
  insert into public.trend_references(school_id,source_url,canonical_url,platform,title,creator_name,description,thumbnail_url,publication_date,duration_seconds,category,age_group,content_format,subject,topic,engagement_metrics,submitted_by)
  values(target_school,reference_input->>'source_url',reference_input->>'canonical_url',reference_input->>'platform',reference_input->>'title',coalesce(reference_input->>'creator_name',''),coalesce(reference_input->>'description',''),nullif(reference_input->>'thumbnail_url',''),nullif(reference_input->>'publication_date','')::date,nullif(reference_input->>'duration_seconds','')::integer,reference_input->>'category',coalesce(reference_input->>'age_group',''),coalesce(reference_input->>'content_format',''),coalesce(reference_input->>'subject',''),coalesce(reference_input->>'topic',''),coalesce(reference_input->'engagement_metrics','{}'),auth.uid()) returning id into new_id;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id,metadata) values(target_school,auth.uid(),'trend_reference.created','trend_reference',new_id::text,jsonb_build_object('platform',reference_input->>'platform'));
  return new_id;
end; $$;
revoke all on function public.create_trend_reference(jsonb) from public;
grant execute on function public.create_trend_reference(jsonb) to authenticated;

create or replace function public.start_trend_analysis(target_reference_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare new_id uuid; target_school uuid;
begin
  select school_id into target_school from public.trend_references where id=target_reference_id;
  if target_school is null or not public.is_school_manager(target_school) then raise exception 'Not authorised' using errcode='42501'; end if;
  if (select count(*) from public.trend_analyses where school_id=target_school and requested_by=auth.uid() and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Analysis rate limit reached' using errcode='P0001';
  end if;
  insert into public.trend_analyses(school_id,trend_reference_id,requested_by) values(target_school,target_reference_id,auth.uid()) returning id into new_id;
  return new_id;
end; $$;
revoke all on function public.start_trend_analysis(uuid) from public;
grant execute on function public.start_trend_analysis(uuid) to authenticated;

create or replace function public.complete_trend_analysis(target_analysis_id uuid, report jsonb, provider_name text, model_name text, actor_user_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare target_school uuid; calculated_score numeric(5,1);
begin
  select school_id into target_school from public.trend_analyses where id=target_analysis_id and status='pending';
  if target_school is null or not exists(select 1 from public.school_members m where m.school_id=target_school and m.user_id=actor_user_id and m.role in ('operator','school_admin')) then raise exception 'Not authorised' using errcode='42501'; end if;
  if jsonb_typeof(report->'observedEvidence')<>'object' or jsonb_typeof(report->'interpretation')<>'object' or jsonb_typeof(report->'risks')<>'array' or jsonb_array_length(report->'risks')>12 or jsonb_typeof(report->'scores')<>'object' or (select count(*) from jsonb_object_keys(report->'scores'))<>7 or not (report->'scores' ?& array['hookStrength','audienceRelevance','storytelling','visualAppeal','educationalValue','repeatability','schoolAdaptability']) or exists(select 1 from jsonb_each_text(report->'scores') s where s.value !~ '^(100(?:\.0+)?|[0-9]{1,2}(?:\.[0-9]+)?)$') or pg_column_size(report)>32768 or char_length(coalesce(provider_name,'')) not between 1 and 120 or char_length(coalesce(model_name,'')) not between 1 and 160 then raise exception 'Invalid analysis' using errcode='22023'; end if;
  begin
    calculated_score := round(((report->'scores'->>'hookStrength')::numeric*0.20 + (report->'scores'->>'audienceRelevance')::numeric*0.15 + (report->'scores'->>'storytelling')::numeric*0.15 + (report->'scores'->>'visualAppeal')::numeric*0.15 + (report->'scores'->>'educationalValue')::numeric*0.15 + (report->'scores'->>'repeatability')::numeric*0.10 + (report->'scores'->>'schoolAdaptability')::numeric*0.10),1);
  exception when others then raise exception 'Invalid score breakdown' using errcode='22023'; end;
  if calculated_score not between 0 and 100 or exists(select 1 from jsonb_each_text(report->'scores') s where s.value::numeric not between 0 and 100) then raise exception 'Invalid score breakdown' using errcode='22023'; end if;
  update public.trend_analyses set status='completed',observed_evidence=report->'observedEvidence',ai_interpretation=report->'interpretation',risks=report->'risks',score_breakdown=report->'scores',opportunity_score=calculated_score,provider=provider_name,model=model_name,completed_at=now() where id=target_analysis_id;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id,metadata) values(target_school,actor_user_id,'trend_analysis.completed','trend_analysis',target_analysis_id::text,jsonb_build_object('provider',provider_name,'model',model_name,'score',calculated_score));
end; $$;
revoke all on function public.complete_trend_analysis(uuid,jsonb,text,text,uuid) from public;
grant execute on function public.complete_trend_analysis(uuid,jsonb,text,text,uuid) to service_role;

create or replace function public.fail_trend_analysis(target_analysis_id uuid, safe_error_code text, actor_user_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare target_school uuid;
begin
  select school_id into target_school from public.trend_analyses where id=target_analysis_id and status='pending';
  if target_school is null or not exists(select 1 from public.school_members m where m.school_id=target_school and m.user_id=actor_user_id and m.role in ('operator','school_admin')) then raise exception 'Not authorised' using errcode='42501'; end if;
  update public.trend_analyses set status='failed',error_code=left(safe_error_code,80),completed_at=now() where id=target_analysis_id;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id,metadata) values(target_school,actor_user_id,'trend_analysis.failed','trend_analysis',target_analysis_id::text,jsonb_build_object('error_code',left(safe_error_code,80)));
end; $$;
revoke all on function public.fail_trend_analysis(uuid,text,uuid) from public;
grant execute on function public.fail_trend_analysis(uuid,text,uuid) to service_role;

create or replace function public.save_three_concepts(target_analysis_id uuid, concepts jsonb, actor_user_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare target_school uuid; batch_id uuid := gen_random_uuid(); item jsonb; item_index integer := 0;
begin
  select school_id into target_school from public.trend_analyses where id=target_analysis_id and status='completed';
  if target_school is null or not exists(select 1 from public.school_members m where m.school_id=target_school and m.user_id=actor_user_id and m.role in ('operator','school_admin')) then raise exception 'Not authorised' using errcode='42501'; end if;
  if jsonb_typeof(concepts)<>'array' or jsonb_array_length(concepts)<>3 or pg_column_size(concepts)>65536 or (select count(distinct lower(value->>'title')) from jsonb_array_elements(concepts))<>3 or (select count(distinct lower(value->>'creativeHook')) from jsonb_array_elements(concepts))<>3 then raise exception 'Exactly three distinct concepts required' using errcode='22023'; end if;
  for item in select value from jsonb_array_elements(concepts) loop
    item_index := item_index + 1;
    if jsonb_typeof(item)<>'object' or char_length(coalesce(item->>'title','')) not between 2 and 160 or char_length(coalesce(item->>'description','')) not between 2 and 1200 or char_length(coalesce(item->>'targetAudience','')) not between 2 and 500 or char_length(coalesce(item->>'creativeHook','')) not between 2 and 500 or char_length(coalesce(item->>'learningObjective','')) not between 2 and 500 or char_length(coalesce(item->>'narrativeStructure','')) not between 2 and 1000 or char_length(coalesce(item->>'visualDirection','')) not between 2 and 1000 or char_length(coalesce(item->>'schoolBrandingOpportunity','')) not between 2 and 800 or char_length(coalesce(item->>'callToAction','')) not between 2 and 400 or char_length(coalesce(item->>'inspirationPattern','')) not between 2 and 500 or char_length(coalesce(item->>'originalityNotes','')) not between 2 and 800 or coalesce(item->>'productionComplexity','') not in ('low','medium','high') or coalesce(item->>'suggestedDurationSeconds','') !~ '^[0-9]+$' or (item->>'suggestedDurationSeconds')::integer not between 15 and 60 then raise exception 'Invalid concept' using errcode='22023'; end if;
    insert into public.content_ideas(school_id,trend_analysis_id,generation_id,concept_index,title,description,concept_json,created_by) values(target_school,target_analysis_id,batch_id,item_index,item->>'title',item->>'description',item,actor_user_id);
  end loop;
  insert into public.audit_events(school_id,actor_id,action,entity_type,entity_id,metadata) values(target_school,actor_user_id,'concepts.generated','trend_analysis',target_analysis_id::text,jsonb_build_object('generation_id',batch_id));
  return batch_id;
end; $$;
revoke all on function public.save_three_concepts(uuid,jsonb,uuid) from public;
grant execute on function public.save_three_concepts(uuid,jsonb,uuid) to service_role;

revoke insert, update, delete on public.trend_references, public.trend_analyses, public.content_ideas from authenticated;
grant select on public.trend_references, public.trend_analyses, public.content_ideas to authenticated;
