-- Online admission applications from the public form.
-- Anyone (including visitors who are not logged in) can submit one as 'pending'.
-- Only staff can read, review or change them.
-- Safe to run more than once: existing policies on this table are removed first.

create table if not exists admissions (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  guardian_name text,
  date_of_birth date,
  phone text,
  email text,
  course text,
  class_level text,
  status text not null default 'pending',
  notes text,
  created_at timestamptz default now()
);

-- Bring an older admissions table (from schema.sql) up to this shape.
alter table admissions add column if not exists notes text;
alter table admissions alter column status set not null;

do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'admissions' loop
    execute format('drop policy %I on public.admissions', p.policyname);
  end loop;
end $$;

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
