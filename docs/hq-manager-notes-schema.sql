-- Draft for the RLFC database only. Apply via reviewed migration after project access is restored.
begin;
create table if not exists public.hq_manager_notes (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null unique,
 author text not null,
 author_name text not null,
 category text not null check(category in ('General update','Weekly report','Registration request','Budget request','Programme notes','Match review')),
 title text not null check(length(trim(title)) between 1 and 160),
 body text not null check(length(trim(body)) between 1 and 6000),
 visibility text not null check(visibility in ('private','leadership')),
 parent_id uuid references public.hq_manager_notes(id) on delete restrict,
 entry_type text not null check(entry_type in ('note','reply','revise','share')),
 created_at timestamptz not null default now(),
 check((entry_type='note' and parent_id is null) or (entry_type<>'note' and parent_id is not null))
);
alter table public.hq_manager_notes enable row level security;
revoke all on public.hq_manager_notes from public,anon,authenticated,service_role;
grant select,insert on public.hq_manager_notes to service_role;
create index if not exists hq_manager_notes_author_idx on public.hq_manager_notes(author,created_at desc);
create index if not exists hq_manager_notes_shared_idx on public.hq_manager_notes(created_at desc) where visibility='leadership';
commit;
