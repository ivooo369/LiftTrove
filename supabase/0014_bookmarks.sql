-- LiftTrove: bookmarks table + RLS policies
-- Allows users to save/bookmark public programs without duplicating them.

create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  program_id uuid not null references public.workout_programs(id) on delete cascade,
  created_at timestamptz not null default now()
);

create unique index if not exists bookmarks_user_program_idx on public.bookmarks (user_id, program_id);
create index if not exists bookmarks_user_id_idx on public.bookmarks (user_id);
create index if not exists bookmarks_program_id_idx on public.bookmarks (program_id);

alter table public.bookmarks enable row level security;

drop policy if exists "bookmarks_read" on public.bookmarks;
create policy "bookmarks_read"
  on public.bookmarks
  for select using (auth.uid() = user_id);

drop policy if exists "bookmarks_insert" on public.bookmarks;
create policy "bookmarks_insert"
  on public.bookmarks
  for insert with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.workout_programs p
      where p.id = program_id and p.is_public = true
    )
  );

drop policy if exists "bookmarks_delete" on public.bookmarks;
create policy "bookmarks_delete"
  on public.bookmarks
  for delete using (auth.uid() = user_id);