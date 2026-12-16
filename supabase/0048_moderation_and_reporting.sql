-- Migration 0048: Content moderation triggers, anti-spam rate limits, profile & program reporting, and auto-quarantine

-- 1. Pure Postgres text moderation helper (mirrors client content-moderation.ts)
create or replace function public.contains_prohibited_text(
  p_text text,
  p_block_links boolean default false,
  p_is_username boolean default false
)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_clean text;
  v_norm text;
  v_collapsed text;
  v_word_rx text := '\m(?:fuck(?:er|ing|ed|s|tard)?|motherfucker(?:s)?|shit(?:ty|head|hole)?|bullshit|bitch(?:es|ing|y)?|asshole(?:s)?|dumbass(?:es)?|jackass(?:es)?|dipshit|cocksucker(?:s)?|cunt(?:s)?|twat(?:s)?|whore(?:s)?|slut(?:s|ty)?|dickhead(?:s)?|prick(?:s)?|wanker(?:s)?|bastard(?:s)?|nigg(?:er|ers|a|as)|faggot(?:s)?|fag(?:s)?|kike(?:s)?|spic(?:s)?|chink(?:s)?|wetback(?:s)?|tranny|retard(?:ed|s)?|porn(?:ography)?|hentai|blowjob(?:s)?|handjob(?:s)?|masturbat(?:e|ion|ing)|pedophil(?:e|es|ia)|nazi(?:s)?|hitler|kys)\M';
begin
  if p_text is null or trim(p_text) = '' then
    return null;
  end if;

  -- Strip zero-width / soft-hyphen characters used to bypass filters
  v_clean := regexp_replace(
    trim(p_text),
    '[' || chr(8203) || chr(8204) || chr(8205) || chr(65279) || chr(173) || ']',
    '',
    'g'
  );

  if p_block_links and v_clean ~* '(?:https?://|www\.|[a-z0-9-]+\.(?:com|net|org|io|gg|xyz|ru|cn|me|co|ly|link|shop|store)\M)' then
    return 'Links and web addresses are not allowed in this field.';
  end if;

  v_norm := lower(translate(v_clean, '@013457!$', 'aoieastis'));

  if lower(v_clean) ~* v_word_rx or v_norm ~* v_word_rx then
    return 'Content contains inappropriate language.';
  end if;

  if p_is_username then
    v_collapsed := regexp_replace(v_norm, '[_\s-]+', '', 'g');
    if v_collapsed = any(array[
      'admin', 'administrator', 'mod', 'moderator', 'support', 'staff',
      'lifttrove', 'official', 'system', 'root', 'help', 'billing', 'security', 'owner'
    ]) then
      return 'This username is reserved.';
    end if;

    if v_collapsed ~* v_word_rx then
      return 'Username contains inappropriate language.';
    end if;
  end if;

  return null;
end;
$$;

-- 2. Moderate user profiles (username, full_name, bio)
create or replace function public.moderate_profile_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_err text;
begin
  if tg_op = 'INSERT' or new.username is distinct from old.username then
    if new.username is not null and char_length(trim(new.username)) > 30 then
      raise exception 'Username cannot exceed 30 characters.' using errcode = '22023';
    end if;
    v_err := public.contains_prohibited_text(new.username, true, true);
    if v_err is not null then
      raise exception '%', v_err using errcode = '22023';
    end if;
  end if;

  if tg_op = 'INSERT' or new.full_name is distinct from old.full_name then
    if new.full_name is not null and char_length(trim(new.full_name)) > 80 then
      raise exception 'Name cannot exceed 80 characters.' using errcode = '22023';
    end if;
    v_err := public.contains_prohibited_text(new.full_name, true, false);
    if v_err is not null then
      raise exception '%', v_err using errcode = '22023';
    end if;
  end if;

  if tg_op = 'INSERT' or new.bio is distinct from old.bio then
    if new.bio is not null and char_length(trim(new.bio)) > 500 then
      raise exception 'Bio cannot exceed 500 characters.' using errcode = '22023';
    end if;
    v_err := public.contains_prohibited_text(new.bio, false, false);
    if v_err is not null then
      raise exception '%', v_err using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_moderate_profile_fields on public.profiles;
create trigger trg_moderate_profile_fields
  before insert or update on public.profiles
  for each row execute function public.moderate_profile_fields();

-- 3. Moderate workout programs (title, description, tags) + anti-spam creation cap
create or replace function public.moderate_workout_program()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_err text;
  v_tag text;
  v_recent_count int;
begin
  if tg_op = 'INSERT' and current_user in ('authenticated', 'anon') and auth.uid() is not null then
    select count(*)::int into v_recent_count
    from public.workout_programs
    where author_id = auth.uid()
      and created_at >= now() - interval '24 hours';

    if v_recent_count >= 25 then
      raise exception 'Daily program creation limit reached (25 per 24h). Please try again tomorrow.' using errcode = '42901';
    end if;
  end if;

  if tg_op = 'INSERT' or new.title is distinct from old.title then
    if new.title is not null and char_length(trim(new.title)) > 120 then
      raise exception 'Program title cannot exceed 120 characters.' using errcode = '22023';
    end if;
    v_err := public.contains_prohibited_text(new.title, true, false);
    if v_err is not null then
      raise exception 'Program title: %', v_err using errcode = '22023';
    end if;
  end if;

  if tg_op = 'INSERT' or new.description is distinct from old.description then
    if new.description is not null and char_length(trim(new.description)) > 2000 then
      raise exception 'Program description cannot exceed 2,000 characters.' using errcode = '22023';
    end if;
    v_err := public.contains_prohibited_text(new.description, false, false);
    if v_err is not null then
      raise exception 'Program description: %', v_err using errcode = '22023';
    end if;
  end if;

  if (tg_op = 'INSERT' or new.tags is distinct from old.tags) and new.tags is not null then
    foreach v_tag in array new.tags loop
      v_err := public.contains_prohibited_text(v_tag, true, false);
      if v_err is not null then
        raise exception 'Program tag "%": %', v_tag, v_err using errcode = '22023';
      end if;
    end loop;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_moderate_workout_program on public.workout_programs;
create trigger trg_moderate_workout_program
  before insert or update on public.workout_programs
  for each row execute function public.moderate_workout_program();

-- 4. Moderate workout days & exercise notes
create or replace function public.moderate_workout_day()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_err text;
begin
  if tg_op = 'INSERT' or new.day_name is distinct from old.day_name then
    v_err := public.contains_prohibited_text(new.day_name, true, false);
    if v_err is not null then
      raise exception 'Day name: %', v_err using errcode = '22023';
    end if;
  end if;

  if tg_op = 'INSERT' or new.day_notes is distinct from old.day_notes then
    v_err := public.contains_prohibited_text(new.day_notes, false, false);
    if v_err is not null then
      raise exception 'Day notes: %', v_err using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_moderate_workout_day on public.workout_days;
create trigger trg_moderate_workout_day
  before insert or update on public.workout_days
  for each row execute function public.moderate_workout_day();

create or replace function public.moderate_workout_exercise()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_err text;
begin
  if tg_op = 'INSERT' or new.notes is distinct from old.notes then
    v_err := public.contains_prohibited_text(new.notes, false, false);
    if v_err is not null then
      raise exception 'Exercise notes: %', v_err using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_moderate_workout_exercise on public.workout_exercises;
create trigger trg_moderate_workout_exercise
  before insert or update on public.workout_exercises
  for each row execute function public.moderate_workout_exercise();

-- 5. Upgrade public.reports for both Programs & Profiles, add status/category, rate limit, & auto-quarantine
alter table public.reports
  alter column program_id drop not null;

alter table public.reports
  add column if not exists target_type text not null default 'program',
  add column if not exists reported_user_id uuid references auth.users(id) on delete cascade,
  add column if not exists category text not null default 'other',
  add column if not exists status text not null default 'open';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'reports_target_type_check' and conrelid = 'public.reports'::regclass
  ) then
    alter table public.reports
      add constraint reports_target_type_check check (target_type in ('program', 'profile'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'reports_category_check' and conrelid = 'public.reports'::regclass
  ) then
    alter table public.reports
      add constraint reports_category_check check (category in ('inappropriate', 'harassment', 'spam', 'impersonation', 'other'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'reports_status_check' and conrelid = 'public.reports'::regclass
  ) then
    alter table public.reports
      add constraint reports_status_check check (status in ('open', 'reviewed', 'dismissed', 'action_taken'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'reports_target_ref_check' and conrelid = 'public.reports'::regclass
  ) then
    alter table public.reports
      add constraint reports_target_ref_check check (
        (target_type = 'program' and program_id is not null) or
        (target_type = 'profile' and reported_user_id is not null)
      );
  end if;
end $$;

create index if not exists reports_reported_user_id_idx on public.reports (reported_user_id);
create index if not exists reports_status_created_idx on public.reports (status, created_at desc);

create unique index if not exists reports_unique_user_program_idx
  on public.reports (user_id, program_id)
  where target_type = 'program' and program_id is not null;

create unique index if not exists reports_unique_user_profile_idx
  on public.reports (user_id, reported_user_id)
  where target_type = 'profile' and reported_user_id is not null;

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
            and p.author_id <> auth.uid()
        )
      )
      or
      (
        target_type = 'profile'
        and reported_user_id is not null
        and reported_user_id <> auth.uid()
      )
    )
  );

-- Anti-spam rate limit on report submissions + auto-quarantine public programs at 3 distinct reporters
create or replace function public.guard_report_submission()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_recent_reports int;
begin
  if current_user in ('authenticated', 'anon') and auth.uid() is not null then
    select count(*)::int into v_recent_reports
    from public.reports
    where user_id = auth.uid()
      and created_at >= now() - interval '24 hours';

    if v_recent_reports >= 15 then
      raise exception 'You have submitted too many reports today. Please try again tomorrow.' using errcode = '42901';
    end if;
  end if;

  new.reason := trim(new.reason);
  if current_user in ('authenticated', 'anon') then
    new.status := 'open';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_report_submission on public.reports;
create trigger trg_guard_report_submission
  before insert on public.reports
  for each row execute function public.guard_report_submission();

create or replace function public.auto_quarantine_reported_program()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_distinct_reporters int;
begin
  if new.target_type = 'program' and new.program_id is not null then
    select count(distinct user_id)::int into v_distinct_reporters
    from public.reports
    where target_type = 'program'
      and program_id = new.program_id
      and status in ('open', 'action_taken');

    if v_distinct_reporters >= 3 then
      update public.workout_programs
      set is_public = false
      where id = new.program_id
        and is_public = true;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_auto_quarantine_reported_program on public.reports;
create trigger trg_auto_quarantine_reported_program
  after insert on public.reports
  for each row execute function public.auto_quarantine_reported_program();
