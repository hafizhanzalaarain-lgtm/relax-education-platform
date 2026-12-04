-- Batches: each course can have several batches (Batch 1, Batch 2...). A batch has one teacher,
-- its own students, and its own class schedule. A student is in one batch per course.
-- Safe to run more than once. Run after 0016.

create table if not exists batches (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references courses(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  teacher_id uuid references profiles(id) on delete set null,
  capacity int not null default 25 check (capacity between 1 and 500),
  starts_on date,
  ends_on date,
  status text not null default 'upcoming' check (status in ('upcoming', 'active', 'completed', 'archived')),
  created_at timestamptz not null default now(),
  unique (course_id, name)
);

create table if not exists batch_enrollments (
  batch_id uuid not null references batches(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (batch_id, student_id)
);

-- Classes belong to a batch (old classes keep batch_id null and still work).
alter table classes add column if not exists batch_id uuid references batches(id) on delete set null;

-- Helper: is the current user the teacher of this batch?
create or replace function is_batch_teacher(p_batch uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from batches where id = p_batch and teacher_id = auth.uid());
$$;

-- Helper: is the current user a student in this batch?
create or replace function is_batch_student(p_batch uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from batch_enrollments where batch_id = p_batch and student_id = auth.uid());
$$;

-- Keep one batch per student per course, and give course access automatically.
create or replace function enforce_one_batch_per_course()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_course uuid;
begin
  select course_id into v_course from batches where id = new.batch_id;
  if exists (
    select 1 from batch_enrollments be join batches b on b.id = be.batch_id
    where be.student_id = new.student_id and b.course_id = v_course and be.batch_id <> new.batch_id
  ) then
    raise exception 'This student is already in another batch of this course';
  end if;
  insert into course_enrollments (course_id, student_id) values (v_course, new.student_id) on conflict do nothing;
  return new;
end $$;

drop trigger if exists batch_one_per_course on batch_enrollments;
create trigger batch_one_per_course before insert on batch_enrollments
  for each row execute function enforce_one_batch_per_course();

-- Capacity check.
create or replace function enforce_batch_capacity()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_cap int; v_count int;
begin
  select capacity into v_cap from batches where id = new.batch_id;
  select count(*) into v_count from batch_enrollments where batch_id = new.batch_id;
  if v_count >= v_cap then raise exception 'This batch is full'; end if;
  return new;
end $$;

drop trigger if exists batch_capacity on batch_enrollments;
create trigger batch_capacity before insert on batch_enrollments
  for each row execute function enforce_batch_capacity();

-- Row level security
alter table batches enable row level security;
alter table batch_enrollments enable row level security;

drop policy if exists "admins manage batches" on batches;
create policy "admins manage batches" on batches for all to authenticated
  using (is_admin_or_above()) with check (is_admin_or_above());

drop policy if exists "teachers read own batches" on batches;
create policy "teachers read own batches" on batches for select to authenticated
  using (teacher_id = auth.uid());

drop policy if exists "students read own batch" on batches;
create policy "students read own batch" on batches for select to authenticated
  using (is_batch_student(id));

drop policy if exists "admins manage batch students" on batch_enrollments;
create policy "admins manage batch students" on batch_enrollments for all to authenticated
  using (is_admin_or_above()) with check (is_admin_or_above());

drop policy if exists "teachers read own batch students" on batch_enrollments;
create policy "teachers read own batch students" on batch_enrollments for select to authenticated
  using (is_batch_teacher(batch_id));

drop policy if exists "students read own enrollment" on batch_enrollments;
create policy "students read own enrollment" on batch_enrollments for select to authenticated
  using (student_id = auth.uid());

-- Teachers create and edit classes only for their own batches.
drop policy if exists "teachers manage own batch classes" on classes;
create policy "teachers manage own batch classes" on classes for all to authenticated
  using (batch_id is not null and is_batch_teacher(batch_id))
  with check (batch_id is not null and is_batch_teacher(batch_id));

drop policy if exists "students see batch classes" on classes;
create policy "students see batch classes" on classes for select to authenticated
  using (batch_id is not null and is_batch_student(batch_id));
