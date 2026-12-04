-- Fix for "Database error saving new user" during sign up.
-- Run this in the Supabase SQL editor (after schema_v2.sql and 0002_bootstrap_super_admin.sql).

-- Make the profile-creating trigger bypass Row Level Security and never block account creation.
create or replace function handle_new_user() returns trigger
language plpgsql security definer
set search_path = public
set row_security = off
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (new.id, new.raw_user_meta_data->>'full_name', 'student')
  on conflict (id) do nothing;
  return new;
exception when others then
  -- Never block sign up because of the profile row. The error is written to the Postgres log.
  raise log 'handle_new_user failed for %: %', new.id, sqlerrm;
  return new;
end;
$$;

-- Make sure the trigger exists and points to the function above.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();
