-- Migration 0050: Repeat-offender moderation locks, strike tracking, temporary suspensions,
-- storage/auth-metadata enforcement, and automatic action_taken escalation.

-- 1. Add server-managed moderation columns to public.profiles
alter table public.profiles
  add column if not exists avatar_locked boolean not null default false,
  add column if not exists username_locked boolean not null default false,
  add column if not exists strike_count integer not null default 0,
  add column if not exists banned_until timestamptz,
  add column if not exists moderation_note text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_strike_count_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_strike_count_check check (strike_count >= 0);
  end if;
end $$;

create index if not exists idx_profiles_banned_until
  on public.profiles (banned_until)
  where banned_until is not null;

-- 2. Protect all server-managed profile fields (credits, tier, locks, strikes, ban) from client tampering
create or replace function public.protect_profile_server_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.subscription_tier := 'free';
      new.ai_credits_remaining := 5;
      new.ai_credits_reset_at := now() + interval '1 day';
      new.avatar_locked := false;
      new.username_locked := false;
      new.strike_count := 0;
      new.banned_until := null;
      new.moderation_note := null;
    elsif tg_op = 'UPDATE' then
      if new.subscription_tier is distinct from old.subscription_tier
         or new.ai_credits_remaining is distinct from old.ai_credits_remaining
         or new.ai_credits_reset_at is distinct from old.ai_credits_reset_at
         or new.avatar_locked is distinct from old.avatar_locked
         or new.username_locked is distinct from old.username_locked
         or new.strike_count is distinct from old.strike_count
         or new.banned_until is distinct from old.banned_until
         or new.moderation_note is distinct from old.moderation_note then
        raise exception 'Server-managed profile fields cannot be updated directly' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- 3. Enforce avatar/username locks & suspensions inside public.moderate_profile_fields()
-- Also automatically clear avatar_url / sanitize unsafe username when an admin locks them in Table Editor.
create or replace function public.moderate_profile_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_err text;
begin
  -- Admin convenience: locking avatar automatically clears avatar_url
  if current_user not in ('authenticated', 'anon') then
    if tg_op = 'UPDATE' and coalesce(new.avatar_locked, false) and not coalesce(old.avatar_locked, false) then
      new.avatar_url := null;
    end if;
    if tg_op = 'UPDATE' and coalesce(new.username_locked, false) and not coalesce(old.username_locked, false) then
      if public.contains_prohibited_text(new.username, true, true) is not null then
        new.username := 'athlete_' || left(replace(new.id::text, '-', ''), 8);
      end if;
    end if;
  end if;

  -- Enforce active suspension & field locks for client requests
  if tg_op = 'UPDATE' and current_user in ('authenticated', 'anon') then
    if old.banned_until is not null and old.banned_until > now() then
      raise exception 'Your account is temporarily suspended from editing profile information.' using errcode = '42501';
    end if;

    if coalesce(old.avatar_locked, false)
       and new.avatar_url is distinct from old.avatar_url
       and nullif(trim(new.avatar_url), '') is not null then
      raise exception 'Your profile picture upload privileges have been locked by moderation.' using errcode = '42501';
    end if;

    if coalesce(old.username_locked, false)
       and new.username is distinct from old.username then
      raise exception 'Your username has been locked by moderation.' using errcode = '42501';
    end if;
  end if;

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

-- 4. Keep auth.users.raw_user_meta_data clean when moderation clears/locks an avatar or resets a username
create or replace function public.sync_auth_moderation_cleanup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clear_avatar boolean;
  v_sync_username boolean;
begin
  v_clear_avatar := (new.avatar_url is null and old.avatar_url is not null)
                    or (coalesce(new.avatar_locked, false) and not coalesce(old.avatar_locked, false));
  v_sync_username := (new.username is distinct from old.username)
                     and (coalesce(new.username_locked, false) or current_user not in ('authenticated', 'anon'));

  if not v_clear_avatar and not v_sync_username then
    return new;
  end if;

  perform set_config('app.in_profile_mod_sync', '1', true);

  if v_clear_avatar then
    update auth.users
    set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'avatar_url'
    where id = new.id
      and raw_user_meta_data ? 'avatar_url';
  end if;

  if v_sync_username then
    update auth.users
    set raw_user_meta_data = jsonb_set(
      coalesce(raw_user_meta_data, '{}'::jsonb),
      '{username}',
      to_jsonb(coalesce(new.username, ''))
    )
    where id = new.id;
  end if;

  perform set_config('app.in_profile_mod_sync', '0', true);

  return new;
end;
$$;

drop trigger if exists trg_sync_auth_moderation_cleanup on public.profiles;
create trigger trg_sync_auth_moderation_cleanup
  after update on public.profiles
  for each row execute function public.sync_auth_moderation_cleanup();

-- 5. Prevent bypassing profile locks/moderation via auth.updateUser() metadata sync
create or replace function public.handle_user_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_avatar_locked boolean := false;
  v_username_locked boolean := false;
  v_banned_until timestamptz;
  v_meta_username text;
  v_meta_full_name text;
  v_meta_avatar text;
begin
  if current_setting('app.in_profile_mod_sync', true) = '1' or pg_trigger_depth() > 1 then
    return new;
  end if;

  select p.avatar_locked, p.username_locked, p.banned_until
  into v_avatar_locked, v_username_locked, v_banned_until
  from public.profiles p
  where p.id = new.id;

  if v_banned_until is not null and v_banned_until > now() then
    return new;
  end if;

  v_meta_username := nullif(trim(new.raw_user_meta_data->>'username'), '');
  if v_meta_username is not null
     and (coalesce(v_username_locked, false) or public.contains_prohibited_text(v_meta_username, true, true) is not null) then
    v_meta_username := null;
  end if;

  v_meta_full_name := nullif(trim(new.raw_user_meta_data->>'full_name'), '');
  if v_meta_full_name is not null
     and public.contains_prohibited_text(v_meta_full_name, true, false) is not null then
    v_meta_full_name := null;
  end if;

  v_meta_avatar := nullif(trim(new.raw_user_meta_data->>'avatar_url'), '');
  if coalesce(v_avatar_locked, false) then
    v_meta_avatar := null;
  end if;

  update public.profiles
  set
    username = coalesce(v_meta_username, username),
    full_name = coalesce(v_meta_full_name, full_name),
    avatar_url = coalesce(v_meta_avatar, avatar_url),
    updated_at = now()
  where id = new.id;

  return new;
end;
$$;

-- 6. Block Storage uploads into "avatars" bucket if avatar_locked = true or account is suspended
create or replace function public.validate_avatar_object()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ext text;
  owner text;
  uid_val uuid;
  v_avatar_locked boolean;
  v_banned_until timestamptz;
begin
  if new.bucket_id <> 'avatars' then
    return new;
  end if;

  ext := lower(nullif(regexp_replace(new.name, '^.*\.([a-z0-9]+)$', '\1', 'ig'), new.name));
  if ext is null or ext not in ('jpg', 'jpeg', 'png', 'webp', 'gif') then
    raise exception 'avatar extension not allowed';
  end if;

  owner := split_part(split_part(new.name, '/', -1), '_', 1);
  if owner !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'avatar file name must start with the uploader user id';
  end if;

  uid_val := coalesce(
    auth.uid(),
    nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  );
  if uid_val is null then
    raise exception 'avatar upload requires an authenticated session';
  end if;
  if owner::uuid is distinct from uid_val then
    raise exception 'avatar must be uploaded under your own user id';
  end if;

  select p.avatar_locked, p.banned_until
  into v_avatar_locked, v_banned_until
  from public.profiles p
  where p.id = uid_val;

  if v_banned_until is not null and v_banned_until > now() then
    raise exception 'Your account is temporarily suspended from uploading profile pictures.';
  end if;

  if coalesce(v_avatar_locked, false) then
    raise exception 'Your profile picture upload privileges have been locked by moderation.';
  end if;

  return new;
end;
$$;

-- 7. Enforce active suspension on workout programs, days, exercises, and reports
create or replace function public.moderate_workout_program()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_err text;
  v_tag text;
  v_recent_count int;
  v_banned_until timestamptz;
begin
  if current_user in ('authenticated', 'anon') and auth.uid() is not null then
    select p.banned_until into v_banned_until
    from public.profiles p
    where p.id = auth.uid();

    if v_banned_until is not null and v_banned_until > now()
       and (tg_op = 'INSERT' or coalesce(new.is_public, false) = true) then
      raise exception 'Your account is temporarily suspended from creating or publishing workout programs.' using errcode = '42501';
    end if;

    if tg_op = 'INSERT' then
      select count(*)::int into v_recent_count
      from public.workout_programs
      where author_id = auth.uid()
        and created_at >= now() - interval '24 hours';

      if v_recent_count >= 25 then
        raise exception 'Daily program creation limit reached (25 per 24h). Please try again tomorrow.' using errcode = '42901';
      end if;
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

create or replace function public.moderate_workout_day()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_err text;
  v_banned_until timestamptz;
  v_is_public boolean;
begin
  if current_user in ('authenticated', 'anon') and auth.uid() is not null then
    select wp.is_public, p.banned_until
    into v_is_public, v_banned_until
    from public.workout_programs wp
    left join public.profiles p on p.id = wp.author_id
    where wp.id = new.program_id;

    if coalesce(v_is_public, false) and v_banned_until is not null and v_banned_until > now() then
      raise exception 'Your account is temporarily suspended from editing public workout programs.' using errcode = '42501';
    end if;
  end if;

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

create or replace function public.moderate_workout_exercise()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_err text;
  v_banned_until timestamptz;
  v_is_public boolean;
begin
  if current_user in ('authenticated', 'anon') and auth.uid() is not null then
    select wp.is_public, p.banned_until
    into v_is_public, v_banned_until
    from public.workout_days wd
    join public.workout_programs wp on wp.id = wd.program_id
    left join public.profiles p on p.id = wp.author_id
    where wd.id = new.day_id;

    if coalesce(v_is_public, false) and v_banned_until is not null and v_banned_until > now() then
      raise exception 'Your account is temporarily suspended from editing public workout programs.' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'INSERT' or new.notes is distinct from old.notes then
    v_err := public.contains_prohibited_text(new.notes, false, false);
    if v_err is not null then
      raise exception 'Exercise notes: %', v_err using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.guard_report_submission()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_recent_reports int;
  v_banned_until timestamptz;
begin
  if current_user in ('authenticated', 'anon') and auth.uid() is not null then
    select p.banned_until into v_banned_until
    from public.profiles p
    where p.id = auth.uid();

    if v_banned_until is not null and v_banned_until > now() then
      raise exception 'Your account is temporarily suspended from submitting reports.' using errcode = '42501';
    end if;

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

-- 8. 1-click moderation escalation when admin changes reports.status -> 'action_taken'
create or replace function public.handle_report_action_taken()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_offender_id uuid;
  v_strike_count int;
  v_cur_username text;
  v_cur_bio text;
  v_lock_avatar boolean := false;
  v_lock_username boolean := false;
  v_reset_username boolean := false;
  v_clear_bio boolean := false;
  v_ban_until timestamptz;
  v_reason text := coalesce(new.reason, '');
  v_cat text := coalesce(new.category, 'other');
begin
  if new.status <> 'action_taken' or old.status = 'action_taken' then
    return new;
  end if;

  if new.target_type = 'profile' then
    v_offender_id := new.reported_user_id;
  elsif new.target_type = 'program' and new.program_id is not null then
    update public.workout_programs
    set is_public = false
    where id = new.program_id
    returning author_id into v_offender_id;

    if v_offender_id is null then
      select author_id into v_offender_id
      from public.workout_programs
      where id = new.program_id;
    end if;
  end if;

  if v_offender_id is null then
    return new;
  end if;

  select coalesce(strike_count, 0), username, bio, banned_until
  into v_strike_count, v_cur_username, v_cur_bio, v_ban_until
  from public.profiles
  where id = v_offender_id
  for update;

  if not found then
    return new;
  end if;

  v_strike_count := v_strike_count + 1;

  if new.target_type = 'profile' then
    if v_cat = 'inappropriate'
       or v_reason ~* '(avatar|photo|pic|picture|image|pfp|nsfw|nud|porn|sex|explicit)' then
      v_lock_avatar := true;
    end if;

    if v_cat = 'impersonation'
       or v_reason ~* '(username|handle|display name|name|impersonat)'
       or public.contains_prohibited_text(v_cur_username, true, true) is not null then
      v_lock_username := true;
      v_reset_username := true;
    end if;

    if v_cat = 'spam'
       or v_reason ~* '(bio|link|promo|spam)'
       or public.contains_prohibited_text(v_cur_bio, true, false) is not null then
      v_clear_bio := true;
    end if;

    -- Fallback: if profile report had generic reason on first offense, still clear & lock avatar
    if not v_lock_avatar and not v_lock_username and not v_clear_bio then
      v_lock_avatar := true;
    end if;
  end if;

  -- Escalate repeat offenders automatically at Strike 2 (7 days) and Strike 3+ (30 days)
  if v_strike_count = 2 then
    v_ban_until := greatest(coalesce(v_ban_until, now()), now() + interval '7 days');
    v_lock_avatar := true;
    v_lock_username := true;
  elsif v_strike_count >= 3 then
    v_ban_until := greatest(coalesce(v_ban_until, now()), now() + interval '30 days');
    v_lock_avatar := true;
    v_lock_username := true;
  end if;

  if public.contains_prohibited_text(v_cur_username, true, true) is not null then
    v_reset_username := true;
  end if;

  update public.profiles
  set
    strike_count = v_strike_count,
    avatar_locked = avatar_locked or v_lock_avatar,
    avatar_url = case when (avatar_locked or v_lock_avatar) then null else avatar_url end,
    username_locked = username_locked or v_lock_username,
    username = case
      when v_reset_username then 'athlete_' || left(replace(v_offender_id::text, '-', ''), 8)
      else username
    end,
    bio = case when v_clear_bio then null else bio end,
    banned_until = v_ban_until,
    updated_at = now()
  where id = v_offender_id;

  if v_strike_count >= 2 then
    update public.workout_programs
    set is_public = false
    where author_id = v_offender_id
      and is_public = true;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_handle_report_action_taken on public.reports;
create trigger trg_handle_report_action_taken
  after update on public.reports
  for each row execute function public.handle_report_action_taken();

-- 9. Optional admin SQL helper for manual one-line enforcement in Supabase SQL Editor
create or replace function public.moderate_user(
  p_user_id uuid,
  p_lock_avatar boolean default null,
  p_lock_username boolean default null,
  p_reset_username boolean default false,
  p_ban_days integer default null,
  p_add_strike boolean default false,
  p_note text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.profiles;
begin
  if current_user in ('authenticated', 'anon') then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  update public.profiles
  set
    avatar_locked = coalesce(p_lock_avatar, avatar_locked),
    avatar_url = case when coalesce(p_lock_avatar, false) then null else avatar_url end,
    username_locked = coalesce(p_lock_username, username_locked),
    username = case
      when p_reset_username then 'athlete_' || left(replace(p_user_id::text, '-', ''), 8)
      else username
    end,
    strike_count = case when p_add_strike then coalesce(strike_count, 0) + 1 else strike_count end,
    banned_until = case
      when p_ban_days is null then banned_until
      when p_ban_days <= 0 then null
      else greatest(coalesce(banned_until, now()), now() + make_interval(days => p_ban_days))
    end,
    moderation_note = coalesce(p_note, moderation_note),
    updated_at = now()
  where id = p_user_id
  returning * into v_row;

  if p_ban_days is not null and p_ban_days > 0 then
    update public.workout_programs
    set is_public = false
    where author_id = p_user_id
      and is_public = true;
  end if;

  return v_row;
end;
$$;

revoke all on function public.moderate_user(uuid, boolean, boolean, boolean, integer, boolean, text) from public, anon, authenticated;
grant execute on function public.moderate_user(uuid, boolean, boolean, boolean, integer, boolean, text) to service_role, postgres;
