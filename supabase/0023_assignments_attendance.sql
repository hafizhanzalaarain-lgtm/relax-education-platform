-- Let's English LMS: batch assignments, grading by batch teachers, and attendance visibility.
-- Safe to run more than once. Run after 0022.

-- Assignments can target a whole course (batch_id null) or one batch.
alter table assignments add column if not exists batch_id uuid references batches(id) on delete cascade;

drop policy if exists "assignments for enrolled" on assignments;
create policy "assignments visible by audience" on assignments for select to authenticated
  using (
    is_admin_or_above()
    or exists (select 1 from courses c where c.id = assignments.course_id and c.teacher_id = auth.uid())
    or (batch_id is not null and is_batch_teacher(batch_id))
    or (batch_id is null and exists (select 1 from course_enrollments e where e.course_id = assignments.course_id and e.student_id = auth.uid()))
    or (batch_id is not null and is_batch_student(batch_id))
  );

-- Batch teachers create and edit assignments for their own batches.
drop policy if exists "batch teachers manage assignments" on assignments;
create policy "batch teachers manage assignments" on assignments for all to authenticated
  using (batch_id is not null and is_batch_teacher(batch_id))
  with check (batch_id is not null and is_batch_teacher(batch_id)
    and course_id = (select b.course_id from batches b where b.id = batch_id));

-- Students send work only for assignments they can see.
drop policy if exists "students submit own" on submissions;
create policy "students submit own" on submissions for insert to authenticated
  with check (student_id = auth.uid() and exists (select 1 from assignments a where a.id = assignment_id));

-- Batch teachers read and grade submissions for their batch assignments.
drop policy if exists "batch teachers read submissions" on submissions;
create policy "batch teachers read submissions" on submissions for select to authenticated
  using (exists (select 1 from assignments a where a.id = submissions.assignment_id and a.batch_id is not null and is_batch_teacher(a.batch_id)));

drop policy if exists "batch teachers grade submissions" on submissions;
create policy "batch teachers grade submissions" on submissions for update to authenticated
  using (exists (select 1 from assignments a where a.id = submissions.assignment_id and a.batch_id is not null and is_batch_teacher(a.batch_id)));

-- Attendance: students see their own; teachers see attendance for their batch classes.
alter table class_attendance enable row level security;

drop policy if exists "students read own attendance" on class_attendance;
create policy "students read own attendance" on class_attendance for select to authenticated
  using (student_id = auth.uid() or is_admin_or_above()
    or exists (select 1 from classes c where c.id = class_attendance.class_id and c.batch_id is not null and is_batch_teacher(c.batch_id))
    or exists (select 1 from classes c where c.id = class_attendance.class_id and c.teacher_id = auth.uid()));
