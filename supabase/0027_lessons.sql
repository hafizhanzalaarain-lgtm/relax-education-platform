-- Let's English LMS: course lessons and student completion tracking.
-- Safe to run more than once. Run after 0026.

create table if not exists lessons (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references courses(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 160),
  body text not null default '',
  position int not null default 0,
  published boolean not null default false,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists lesson_progress (
  lesson_id uuid not null references lessons(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (lesson_id, student_id)
);

alter table lessons enable row level security;
alter table lesson_progress enable row level security;

-- Students read published lessons of courses they are enrolled in. Staff see everything for their courses.
drop policy if exists "lessons visible" on lessons;
create policy "lessons visible" on lessons for select to authenticated
  using (
    is_admin_or_above()
    or exists (select 1 from courses c where c.id = lessons.course_id and c.teacher_id = auth.uid())
    or exists (select 1 from batches b where b.course_id = lessons.course_id and b.teacher_id = auth.uid())
    or (published and exists (select 1 from course_enrollments e where e.course_id = lessons.course_id and e.student_id = auth.uid()))
  );

-- Admins, course teachers, and batch teachers of the course manage lessons.
drop policy if exists "lessons managed by staff" on lessons;
create policy "lessons managed by staff" on lessons for all to authenticated
  using (
    is_admin_or_above()
    or exists (select 1 from courses c where c.id = lessons.course_id and c.teacher_id = auth.uid())
    or exists (select 1 from batches b where b.course_id = lessons.course_id and b.teacher_id = auth.uid())
  )
  with check (
    is_admin_or_above()
    or exists (select 1 from courses c where c.id = lessons.course_id and c.teacher_id = auth.uid())
    or exists (select 1 from batches b where b.course_id = lessons.course_id and b.teacher_id = auth.uid())
  );

-- Students mark lessons complete for themselves. Staff can see everyone's progress.
drop policy if exists "students track own lesson progress" on lesson_progress;
create policy "students track own lesson progress" on lesson_progress for all to authenticated
  using (student_id = auth.uid() or is_admin_or_above()
    or exists (select 1 from lessons l where l.id = lesson_progress.lesson_id and (
      exists (select 1 from courses c where c.id = l.course_id and c.teacher_id = auth.uid())
      or exists (select 1 from batches b where b.course_id = l.course_id and b.teacher_id = auth.uid()))))
  with check (student_id = auth.uid()
    and exists (select 1 from lessons l join course_enrollments e on e.course_id = l.course_id
                where l.id = lesson_progress.lesson_id and l.published and e.student_id = auth.uid()));
