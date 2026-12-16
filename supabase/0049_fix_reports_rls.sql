-- Migration 0049: Fix reports RLS for reporter's own rows (.insert().select() + duplicate check)
-- and handle NULL author_id on seeded public programs.

drop policy if exists "reports_read" on public.reports;
create policy "reports_read"
  on public.reports
  for select using (auth.uid() = user_id);

drop policy if exists "reports_insert" on public.reports;
create policy "reports_insert"
  on public.reports
  for insert with check (
    auth.uid() = user_id
    and char_length(trim(reason)) between 3 and 500
    and (
      (
        target_type = 'program'
        and program_id is not null
        and exists (
          select 1 from public.workout_programs p
          where p.id = program_id
            and p.is_public = true
            and p.author_id is distinct from auth.uid()
        )
      )
      or
      (
        target_type = 'profile'
        and reported_user_id is not null
        and reported_user_id is distinct from auth.uid()
      )
    )
  );
