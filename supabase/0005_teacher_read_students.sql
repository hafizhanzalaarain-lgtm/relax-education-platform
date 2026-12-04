-- Let's English LMS: teachers can read names of students enrolled in their own courses (needed for grading).
-- Run after 0004_assessments.sql.

create policy "teachers read enrolled students" on profiles for select
  using (
    exists (
      select 1
      from course_enrollments e
      join courses c on c.id = e.course_id
      where e.student_id = profiles.id
        and c.teacher_id = auth.uid()
    )
  );
