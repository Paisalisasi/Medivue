-- Idempotent upgrade of the existing Medivue schema; run after schema.sql.
begin;

create index if not exists symptom_sessions_owner_created
  on public.symptom_sessions (user_id, created_at desc);
create index if not exists diary_entries_owner_created
  on public.diary_entries (user_id, created_at desc);
create table if not exists public.doctor_letters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id text not null,
  letter jsonb not null check (jsonb_typeof(letter) = 'object'),
  created_at timestamptz not null default now(),
  unique (user_id, document_id)
);
create index if not exists doctor_letters_owner_created
  on public.doctor_letters (user_id, created_at desc);

-- Copy account-owned letters written by versions using the session JSON column.
insert into public.doctor_letters (user_id, document_id, letter, created_at)
select user_id, answers->'doctorLetter'->>'documentId', answers->'doctorLetter', coalesce(created_at, now())
from public.symptom_sessions
where user_id is not null
  and jsonb_typeof(answers->'doctorLetter') = 'object'
  and nullif(answers->'doctorLetter'->>'documentId', '') is not null
on conflict (user_id, document_id) do nothing;

-- Keep existing policies, adding an owner-only boundary that they cannot bypass.
do $$
declare
  table_name text;
  owner_column text;
begin
  foreach table_name in array array['profiles','checkins','symptom_sessions','diary_entries','doctor_letters']
  loop
    owner_column := case when table_name = 'profiles' then 'id' else 'user_id' end;
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);
    execute format('revoke all on table public.%I from anon, public', table_name);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', table_name);
    execute format('drop policy if exists medivue_owner_access on public.%I', table_name);
    execute format('drop policy if exists medivue_owner_boundary on public.%I', table_name);
    execute format('create policy medivue_owner_access on public.%I for all to authenticated using ((select auth.uid()) = %I) with check ((select auth.uid()) = %I)', table_name, owner_column, owner_column);
    execute format('create policy medivue_owner_boundary on public.%I as restrictive for all to authenticated using ((select auth.uid()) = %I) with check ((select auth.uid()) = %I)', table_name, owner_column, owner_column);
  end loop;
end $$;

-- A diary entry cannot reference another account's triage session.
drop policy if exists diary_session_owner on public.diary_entries;
create policy diary_session_owner on public.diary_entries as restrictive
  for all to authenticated
  using (true)
  with check (session_id is null or exists (
    select 1 from public.symptom_sessions s
    where s.id = diary_entries.session_id and s.user_id = (select auth.uid())
  ));

commit;
