-- Let's English LMS: core schema (Phase 1)
-- Run on a FRESH Supabase project (SQL Editor > New query). Not yet tested against a live project.

create extension if not exists pgcrypto;

-- ============ Roles & profiles ============
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  avatar_url text,
  role text not null default 'student' check (role in ('super_admin', 'admin', 'teacher', 'student')),
  is_active boolean not null default true,
  created_at timestamptz default now()
);

-- Global switches managed by Super Admin (e.g. teacher panel on/off)
create table if not exists settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz default now()
);
insert into settings (key, value) values ('teacher_panel_enabled', 'true'::jsonb)
  on conflict (key) do nothing;

-- ============ Role helpers (security definer avoids RLS recursion) ============
create or replace function current_app_role() returns text
language sql security definer stable set search_path = public as $$
  select role from profiles where id = auth.uid();
$$;

create or replace function is_super_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select coalesce(current_app_role() = 'super_admin', false);
$$;

create or replace function is_admin_or_above() returns boolean
language sql security definer stable set search_path = public as $$
  select coalesce(current_app_role() in ('super_admin', 'admin'), false);
$$;

-- Teachers are allowed only while the panel is enabled. When it is disabled, Admin does teacher work.
create or replace function can_teach() returns boolean
language sql security definer stable set search_path = public as $$
  select is_admin_or_above()
      or (current_app_role() = 'teacher'
          and coalesce((select value::text = 'true' from settings where key = 'teacher_panel_enabled'), false));
$$;

-- ============ Guard: only Super Admin may change roles of admins/super admins ============
create or replace function guard_profile_changes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Trusted SQL editor / service role (no logged-in user): allow, so the first Super Admin can be created
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- New accounts can never be created with an elevated role from the client
    if new.role <> 'student' and not is_super_admin() then
      raise exception 'Only Super Admin can assign roles';
    end if;
    return new;
  end if;

  if new.role is distinct from old.role or new.is_active is distinct from old.is_active then
    if not is_super_admin() then
      if not is_admin_or_above() then
        raise exception 'Only admins can change roles';
      end if;
      if old.role in ('super_admin', 'admin') or new.role in ('super_admin', 'admin') then
        raise exception 'Only Super Admin can change admin or super admin accounts';
      end if;
    end if;
  end if;
  if new.is_active is distinct from old.is_active and not is_admin_or_above() then
    raise exception 'Only admins can deactivate accounts';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard on profiles;
create trigger profiles_guard before insert or update on profiles
  for each row execute function guard_profile_changes();

-- Create a profile for every new account (always as student)
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, role) values (new.id, new.raw_user_meta_data->>'full_name', 'student');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ============ Courses, enrollment, classes ============
create table if not exists courses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  level text,
  thumbnail_url text,
  price numeric(10, 2) default 0,
  teacher_id uuid references profiles(id) on delete set null,
  is_published boolean not null default false,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists course_enrollments (
  course_id uuid references courses(id) on delete cascade,
  student_id uuid references profiles(id) on delete cascade,
  enrolled_at timestamptz default now(),
  primary key (course_id, student_id)
);

create table if not exists classes (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references courses(id) on delete cascade,
  title text not null,
  teacher_id uuid references profiles(id) on delete set null,
  starts_at timestamptz not null,
  duration_minutes int default 60,
  room_id text unique default encode(gen_random_bytes(9), 'hex'),
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'ended', 'cancelled')),
  created_at timestamptz default now()
);

create table if not exists class_attendance (
  class_id uuid references classes(id) on delete cascade,
  student_id uuid references profiles(id) on delete cascade,
  joined_at timestamptz default now(),
  left_at timestamptz,
  primary key (class_id, student_id)
);

-- ============ Study materials & progress ============
create table if not exists materials (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references courses(id) on delete cascade,
  title text not null,
  kind text not null check (kind in ('pdf', 'video', 'audio', 'document', 'image', 'link')),
  file_url text not null,
  position int default 0,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists material_views (
  material_id uuid references materials(id) on delete cascade,
  student_id uuid references profiles(id) on delete cascade,
  viewed_at timestamptz default now(),
  primary key (material_id, student_id)
);

-- ============ Assignments ============
create table if not exists assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references courses(id) on delete cascade,
  title text not null,
  instructions text,
  file_url text,
  due_at timestamptz,
  max_marks int default 10,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid references assignments(id) on delete cascade,
  student_id uuid references profiles(id) on delete cascade,
  text_answer text,
  file_url text,
  submitted_at timestamptz default now(),
  marks numeric(6, 2),
  feedback text,
  graded_by uuid references profiles(id) on delete set null,
  graded_at timestamptz,
  unique (assignment_id, student_id)
);

-- ============ Quizzes / tests ============
create table if not exists quizzes (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references courses(id) on delete cascade,
  title text not null,
  duration_minutes int default 30,
  pass_marks int default 0,
  is_published boolean not null default false,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid references quizzes(id) on delete cascade,
  position int default 0,
  type text not null check (type in ('mcq', 'true_false', 'yes_no', 'short')),
  prompt text not null,
  options jsonb,
  answer text,
  marks int default 1,
  grading_mode text not null default 'auto' check (grading_mode in ('auto', 'manual')),
  media_url text,
  media_type text check (media_type in ('audio', 'video'))
);

create table if not exists quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid references quizzes(id) on delete cascade,
  student_id uuid references profiles(id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  auto_score numeric(6, 2) default 0,
  manual_score numeric(6, 2),
  status text not null default 'submitted' check (status in ('submitted', 'graded')),
  submitted_at timestamptz default now()
);

-- ============ Certificates ============
create table if not exists certificate_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  body_html text not null,
  background_url text,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists certificates (
  id uuid primary key default gen_random_uuid(),
  serial text not null unique default upper(encode(gen_random_bytes(6), 'hex')),
  student_id uuid references profiles(id) on delete cascade,
  course_id uuid references courses(id) on delete set null,
  quiz_id uuid references quizzes(id) on delete set null,
  template_id uuid references certificate_templates(id) on delete set null,
  issued_by uuid references profiles(id) on delete set null,
  issued_at timestamptz default now()
);

-- ============ CMS (block-based) ============
create table if not exists cms_pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  status text not null default 'draft' check (status in ('draft', 'published')),
  updated_at timestamptz default now()
);

create table if not exists cms_blocks (
  id uuid primary key default gen_random_uuid(),
  page_id uuid references cms_pages(id) on delete cascade,
  type text not null,                 -- hero, text, banner, course_list, faq, footer, etc.
  position int not null default 0,
  data jsonb not null default '{}'::jsonb,
  is_visible boolean not null default true
);

-- ============ Notifications (in-app; email delivery added in Phase 3) ============
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade,
  title text not null,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz default now()
);

-- ============ Row Level Security ============
alter table profiles enable row level security;
alter table settings enable row level security;
alter table courses enable row level security;
alter table course_enrollments enable row level security;
alter table classes enable row level security;
alter table class_attendance enable row level security;
alter table materials enable row level security;
alter table material_views enable row level security;
alter table assignments enable row level security;
alter table submissions enable row level security;
alter table quizzes enable row level security;
alter table quiz_questions enable row level security;
alter table quiz_attempts enable row level security;
alter table certificate_templates enable row level security;
alter table certificates enable row level security;
alter table cms_pages enable row level security;
alter table cms_blocks enable row level security;
alter table notifications enable row level security;

-- profiles
create policy "profiles read own or admin" on profiles for select
  using (id = auth.uid() or is_admin_or_above());
create policy "profiles update own basic info" on profiles for update
  using (id = auth.uid() or is_admin_or_above()) with check (id = auth.uid() or is_admin_or_above());
create policy "admins create profiles" on profiles for insert
  with check (is_admin_or_above());

-- settings: everyone can read the switches, only Super Admin changes them
create policy "settings read" on settings for select using (true);
create policy "super admin manages settings" on settings for all
  using (is_super_admin()) with check (is_super_admin());

-- courses: published courses are public; staff see everything they manage
create policy "published courses public" on courses for select
  using (is_published or is_admin_or_above() or teacher_id = auth.uid());
create policy "teachers manage own courses" on courses for all
  using (is_admin_or_above() or (can_teach() and teacher_id = auth.uid()))
  with check (is_admin_or_above() or (can_teach() and teacher_id = auth.uid()));

-- enrollment: students see their own, staff manage
create policy "enrollment own or staff" on course_enrollments for select
  using (student_id = auth.uid() or is_admin_or_above()
         or exists (select 1 from courses c where c.id = course_id and c.teacher_id = auth.uid()));
create policy "students self enroll" on course_enrollments for insert
  with check (student_id = auth.uid() and exists (select 1 from courses c where c.id = course_id and c.is_published));
create policy "staff manage enrollment" on course_enrollments for delete
  using (is_admin_or_above());

-- classes: visible to enrolled students and course teacher; teachers schedule their own
create policy "class visible to enrolled" on classes for select
  using (is_admin_or_above() or teacher_id = auth.uid()
         or exists (select 1 from course_enrollments e where e.course_id = classes.course_id and e.student_id = auth.uid()));
create policy "teachers manage own classes" on classes for all
  using (is_admin_or_above() or (can_teach() and teacher_id = auth.uid()))
  with check (is_admin_or_above() or (can_teach() and teacher_id = auth.uid()));

create policy "attendance own or staff" on class_attendance for select
  using (student_id = auth.uid() or is_admin_or_above());
create policy "student records own attendance" on class_attendance for insert
  with check (student_id = auth.uid());

-- materials, assignments, quizzes: enrolled students read; course owner or admin writes
create policy "materials for enrolled" on materials for select
  using (is_admin_or_above() or exists (select 1 from course_enrollments e where e.course_id = materials.course_id and e.student_id = auth.uid())
         or exists (select 1 from courses c where c.id = materials.course_id and c.teacher_id = auth.uid()));
create policy "owners manage materials" on materials for all
  using (is_admin_or_above() or (can_teach() and exists (select 1 from courses c where c.id = course_id and c.teacher_id = auth.uid())))
  with check (is_admin_or_above() or (can_teach() and exists (select 1 from courses c where c.id = course_id and c.teacher_id = auth.uid())));

create policy "own material views" on material_views for all
  using (student_id = auth.uid() or is_admin_or_above()) with check (student_id = auth.uid());

create policy "assignments for enrolled" on assignments for select
  using (is_admin_or_above() or exists (select 1 from course_enrollments e where e.course_id = assignments.course_id and e.student_id = auth.uid())
         or exists (select 1 from courses c where c.id = assignments.course_id and c.teacher_id = auth.uid()));
create policy "owners manage assignments" on assignments for all
  using (is_admin_or_above() or (can_teach() and exists (select 1 from courses c where c.id = course_id and c.teacher_id = auth.uid())))
  with check (is_admin_or_above() or (can_teach() and exists (select 1 from courses c where c.id = course_id and c.teacher_id = auth.uid())));

-- submissions: student sees and writes own; course teacher and admin grade
create policy "submissions own or grader" on submissions for select
  using (student_id = auth.uid() or is_admin_or_above()
         or exists (select 1 from assignments a join courses c on c.id = a.course_id
                    where a.id = submissions.assignment_id and c.teacher_id = auth.uid()));
create policy "students submit own" on submissions for insert
  with check (student_id = auth.uid());
create policy "students edit own before grading" on submissions for update
  using (student_id = auth.uid() and marks is null) with check (student_id = auth.uid());
create policy "graders update" on submissions for update
  using (is_admin_or_above() or (can_teach() and exists (select 1 from assignments a join courses c on c.id = a.course_id
                    where a.id = submissions.assignment_id and c.teacher_id = auth.uid())));

-- quizzes: published quizzes visible to enrolled students; questions hidden from students until published
create policy "quizzes visible" on quizzes for select
  using ((is_published and exists (select 1 from course_enrollments e where e.course_id = quizzes.course_id and e.student_id = auth.uid()))
         or is_admin_or_above() or exists (select 1 from courses c where c.id = quizzes.course_id and c.teacher_id = auth.uid()));
create policy "owners manage quizzes" on quizzes for all
  using (is_admin_or_above() or (can_teach() and exists (select 1 from courses c where c.id = course_id and c.teacher_id = auth.uid())))
  with check (is_admin_or_above() or (can_teach() and exists (select 1 from courses c where c.id = course_id and c.teacher_id = auth.uid())));

create policy "quiz questions visible with quiz" on quiz_questions for select
  using (exists (select 1 from quizzes q where q.id = quiz_questions.quiz_id
         and ((q.is_published and exists (select 1 from course_enrollments e where e.course_id = q.course_id and e.student_id = auth.uid()))
              or is_admin_or_above() or exists (select 1 from courses c where c.id = q.course_id and c.teacher_id = auth.uid()))));
create policy "owners manage questions" on quiz_questions for all
  using (is_admin_or_above() or (can_teach() and exists (select 1 from quizzes q join courses c on c.id = q.course_id
                  where q.id = quiz_questions.quiz_id and c.teacher_id = auth.uid())))
  with check (is_admin_or_above() or (can_teach() and exists (select 1 from quizzes q join courses c on c.id = q.course_id
                  where q.id = quiz_questions.quiz_id and c.teacher_id = auth.uid())));

create policy "attempts own or grader" on quiz_attempts for select
  using (student_id = auth.uid() or is_admin_or_above()
         or exists (select 1 from quizzes q join courses c on c.id = q.course_id where q.id = quiz_attempts.quiz_id and c.teacher_id = auth.uid()));
create policy "students submit attempts" on quiz_attempts for insert
  with check (student_id = auth.uid());
create policy "graders grade attempts" on quiz_attempts for update
  using (is_admin_or_above() or (can_teach() and exists (select 1 from quizzes q join courses c on c.id = q.course_id
                  where q.id = quiz_attempts.quiz_id and c.teacher_id = auth.uid())));

-- certificates: student reads own; admin and super admin issue
create policy "certificate templates staff" on certificate_templates for all
  using (is_admin_or_above() or (can_teach() and created_by = auth.uid()))
  with check (is_admin_or_above() or (can_teach() and created_by = auth.uid()));
create policy "certificates own or admin" on certificates for select
  using (student_id = auth.uid() or is_admin_or_above());
create policy "admins issue certificates" on certificates for insert
  with check (is_admin_or_above());

-- CMS: public reads published pages; admins and super admin edit
create policy "published pages public" on cms_pages for select
  using (status = 'published' or is_admin_or_above());
create policy "admins manage pages" on cms_pages for all
  using (is_admin_or_above()) with check (is_admin_or_above());

create policy "visible blocks public" on cms_blocks for select
  using (is_visible or is_admin_or_above());
create policy "admins manage blocks" on cms_blocks for all
  using (is_admin_or_above()) with check (is_admin_or_above());

-- notifications: own only
create policy "own notifications" on notifications for select using (user_id = auth.uid());
create policy "own notifications update" on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "staff send notifications" on notifications for insert with check (is_admin_or_above() or can_teach());

-- ============ Make the first Super Admin (run once, replace the email) ============
-- update profiles set role = 'super_admin' where id = (select id from auth.users where email = 'you@example.com');
