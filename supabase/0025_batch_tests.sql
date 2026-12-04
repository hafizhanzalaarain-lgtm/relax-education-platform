-- Let's English LMS: teachers of a course's batches can build and grade its tests.
-- Safe to run more than once. Run after 0024.

-- Quizzes belong to a course. Any teacher of a batch in that course can manage them.
drop policy if exists "batch teachers manage course quizzes" on quizzes;
create policy "batch teachers manage course quizzes" on quizzes for all to authenticated
  using (exists (select 1 from batches b where b.course_id = quizzes.course_id and b.teacher_id = auth.uid()))
  with check (exists (select 1 from batches b where b.course_id = quizzes.course_id and b.teacher_id = auth.uid()));

drop policy if exists "batch teachers manage quiz questions" on quiz_questions;
create policy "batch teachers manage quiz questions" on quiz_questions for all to authenticated
  using (exists (select 1 from quizzes q join batches b on b.course_id = q.course_id
                 where q.id = quiz_questions.quiz_id and b.teacher_id = auth.uid()))
  with check (exists (select 1 from quizzes q join batches b on b.course_id = q.course_id
                 where q.id = quiz_questions.quiz_id and b.teacher_id = auth.uid()));

-- Batch teachers read and grade attempts on their course's tests.
drop policy if exists "batch teachers read attempts" on quiz_attempts;
create policy "batch teachers read attempts" on quiz_attempts for select to authenticated
  using (exists (select 1 from quizzes q join batches b on b.course_id = q.course_id
                 where q.id = quiz_attempts.quiz_id and b.teacher_id = auth.uid()));

drop policy if exists "batch teachers grade attempts" on quiz_attempts;
create policy "batch teachers grade attempts" on quiz_attempts for update to authenticated
  using (exists (select 1 from quizzes q join batches b on b.course_id = q.course_id
                 where q.id = quiz_attempts.quiz_id and b.teacher_id = auth.uid()));
