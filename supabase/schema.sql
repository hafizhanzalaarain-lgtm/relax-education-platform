-- Run this in Supabase: SQL Editor > New query > Run.

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'student' check (role in ('student', 'teacher', 'admin')),
  created_at timestamptz default now()
);

create table if not exists courses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  teacher_id uuid references profiles(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists live_classes (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references courses(id) on delete cascade,
  title text not null,
  room_name text,
  starts_at timestamptz not null
);

create table if not exists assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references courses(id) on delete cascade,
  title text not null,
  description text,
  due_at timestamptz,
  file_url text
);

create table if not exists submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid references assignments(id) on delete cascade,
  student_id uuid references profiles(id) on delete cascade,
  content text,
  file_url text,
  submitted_at timestamptz default now()
);

create table if not exists tests (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references courses(id) on delete cascade,
  title text not null,
  duration_minutes int default 30,
  published boolean default false
);

create table if not exists questions (
  id uuid primary key default gen_random_uuid(),
  test_id uuid references tests(id) on delete cascade,
  position int default 0,
  type text not null check (type in ('mcq', 'true_false', 'yes_no', 'short')),
  prompt text not null,
  options jsonb,
  answer text,
  marks int default 1,
  media_url text,
  media_type text check (media_type in ('audio', 'video'))
);

create table if not exists attempts (
  id uuid primary key default gen_random_uuid(),
  test_id uuid references tests(id) on delete cascade,
  student_id uuid references profiles(id) on delete cascade,
  answers jsonb,
  score int,
  submitted_at timestamptz default now()
);

create table if not exists admissions (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  guardian_name text,
  date_of_birth date,
  phone text,
  email text,
  course text,
  class_level text,
  status text default 'pending',
  created_at timestamptz default now()
);

-- Create a profile automatically when someone registers
create or replace function handle_new_user() returns trigger as $$
begin
  insert into profiles (id, full_name) values (new.id, new.raw_user_meta_data->>'full_name');
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- Helper: is the current user a teacher or admin?
create or replace function is_staff() returns boolean as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('teacher', 'admin'));
$$ language sql security definer stable;

-- Row Level Security
alter table profiles enable row level security;
alter table courses enable row level security;
alter table live_classes enable row level security;
alter table assignments enable row level security;
alter table submissions enable row level security;
alter table tests enable row level security;
alter table questions enable row level security;
alter table attempts enable row level security;
alter table admissions enable row level security;

create policy "own profile read" on profiles for select using (auth.uid() = id or is_staff());
create policy "own profile update" on profiles for update using (auth.uid() = id);

create policy "courses public read" on courses for select using (true);
create policy "staff manage courses" on courses for all using (is_staff()) with check (is_staff());

create policy "classes public read" on live_classes for select using (true);
create policy "staff manage classes" on live_classes for all using (is_staff()) with check (is_staff());

create policy "assignments public read" on assignments for select using (true);
create policy "staff manage assignments" on assignments for all using (is_staff()) with check (is_staff());

create policy "students own submissions" on submissions for all using (student_id = auth.uid() or is_staff()) with check (student_id = auth.uid());

create policy "published tests read" on tests for select using (published or is_staff());
create policy "staff manage tests" on tests for all using (is_staff()) with check (is_staff());

create policy "questions read with test" on questions for select using (true);
create policy "staff manage questions" on questions for all using (is_staff()) with check (is_staff());

create policy "students own attempts" on attempts for all using (student_id = auth.uid() or is_staff()) with check (student_id = auth.uid());

create policy "anyone can apply" on admissions for insert with check (true);
create policy "staff read admissions" on admissions for select using (is_staff());
create policy "staff update admissions" on admissions for update using (is_staff());

-- To make a teacher or admin, run (replace the email):
-- update profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
