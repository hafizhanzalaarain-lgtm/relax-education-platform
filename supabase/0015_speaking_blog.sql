-- Speaking practice (voice recordings with teacher pronunciation feedback) and the public blog.
-- Safe to run more than once.

create table if not exists speaking_tasks (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references courses(id) on delete cascade,
  prompt text not null check (char_length(prompt) between 3 and 1000),
  model_path text,                      -- optional model recording in the materials bucket
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists speaking_submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references speaking_tasks(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade,
  file_path text not null,              -- in the submissions bucket: <student_id>/speaking/<task>/...
  submitted_at timestamptz not null default now(),
  score numeric(5, 2),
  feedback text,
  graded_by uuid references profiles(id) on delete set null,
  graded_at timestamptz,
  unique (task_id, student_id)
);

alter table speaking_tasks enable row level security;
alter table speaking_submissions enable row level security;

drop policy if exists "read speaking tasks" on speaking_tasks;
create policy "read speaking tasks" on speaking_tasks for select to authenticated
  using (
    is_admin_or_above() or can_teach()
    or exists (select 1 from course_enrollments e where e.course_id = speaking_tasks.course_id and e.student_id = auth.uid())
  );

drop policy if exists "staff manage speaking tasks" on speaking_tasks;
create policy "staff manage speaking tasks" on speaking_tasks for all to authenticated
  using (is_admin_or_above() or (can_teach() and created_by = auth.uid()))
  with check (is_admin_or_above() or can_teach());

drop policy if exists "read own or staff speaking" on speaking_submissions;
create policy "read own or staff speaking" on speaking_submissions for select to authenticated
  using (student_id = auth.uid() or is_admin_or_above() or can_teach());

drop policy if exists "student submits speaking" on speaking_submissions;
create policy "student submits speaking" on speaking_submissions for insert to authenticated
  with check (
    student_id = auth.uid()
    and exists (select 1 from speaking_tasks t join course_enrollments e on e.course_id = t.course_id
                where t.id = task_id and e.student_id = auth.uid())
  );

drop policy if exists "student resends until graded" on speaking_submissions;
create policy "student resends until graded" on speaking_submissions for update to authenticated
  using (student_id = auth.uid() and score is null)
  with check (student_id = auth.uid() and score is null);

drop policy if exists "staff grade speaking" on speaking_submissions;
create policy "staff grade speaking" on speaking_submissions for update to authenticated
  using (is_admin_or_above() or can_teach())
  with check (is_admin_or_above() or can_teach());

-- Blog: anyone can read published posts; staff write them.
create table if not exists blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (char_length(title) between 3 and 200),
  excerpt text,
  body text not null,
  published boolean not null default false,
  author_id uuid references profiles(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now()
);

alter table blog_posts enable row level security;

drop policy if exists "public reads published posts" on blog_posts;
create policy "public reads published posts" on blog_posts for select
  to anon, authenticated
  using (published or is_admin_or_above());

drop policy if exists "admins write posts" on blog_posts;
create policy "admins write posts" on blog_posts for all to authenticated
  using (is_admin_or_above()) with check (is_admin_or_above());
