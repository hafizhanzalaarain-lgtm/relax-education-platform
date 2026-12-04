-- Online admission applications from the public form.
-- Anyone (including visitors who are not logged in) can submit one as 'pending'.
-- Only staff can read, review or change them.

create table if not exists admissions (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(full_name) between 2 and 120),
  guardian_name text not null check (char_length(guardian_name) between 2 and 120),
  date_of_birth date not null,
  phone text not null check (char_length(phone) between 7 and 30),
  email text check (email is null or char_length(email) <= 200),
  course text,
  class_level text,
  status text not null default 'pending' check (status in ('pending', 'contacted', 'accepted', 'rejected')),
  notes text,
  created_at timestamptz default now()
);

alter table admissions enable row level security;

-- Public form: insert only, and only as pending. Visitors cannot read other applications.
create policy "anyone submits admission" on admissions for insert
  to anon, authenticated
  with check (status = 'pending');

create policy "staff read admissions" on admissions for select
  to authenticated
  using (is_admin_or_above());

create policy "staff update admissions" on admissions for update
  to authenticated
  using (is_admin_or_above())
  with check (is_admin_or_above());

create policy "super admin deletes admissions" on admissions for delete
  to authenticated
  using (is_super_admin());
