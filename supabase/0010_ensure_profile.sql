-- Let a logged-in user create their own profile row if it is missing.
-- The app calls this on login, so a missing profile cannot block enrollments or submissions.
-- Only creates a 'student' row for the caller; it never changes an existing role.

create or replace function ensure_my_profile()
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return;
  end if;
  insert into public.profiles (id, full_name, role)
  select u.id, u.raw_user_meta_data->>'full_name', 'student'
  from auth.users u
  where u.id = auth.uid()
  on conflict (id) do nothing;
end $$;

grant execute on function ensure_my_profile() to authenticated;
