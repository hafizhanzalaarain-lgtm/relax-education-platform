-- Create a profile for every login account that does not have one.
-- Needed when accounts were created before the profiles table was rebuilt, or when the
-- signup trigger failed. Without a profile, enrollments and submissions fail on the foreign key.
-- Safe to run more than once. New accounts keep the role 'student'; staff roles are set by Super Admin.

insert into public.profiles (id, full_name, role)
select u.id, u.raw_user_meta_data->>'full_name', 'student'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;
