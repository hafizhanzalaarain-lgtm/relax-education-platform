-- Let's English LMS: materials for a whole course, one batch, or one student.
-- Safe to run more than once. Run after 0021.

alter table materials add column if not exists audience text not null default 'course';
alter table materials add column if not exists batch_id uuid references batches(id) on delete cascade;
alter table materials add column if not exists student_id uuid references profiles(id) on delete cascade;
alter table materials drop constraint if exists materials_audience_check;
alter table materials add constraint materials_audience_check check (
  (audience = 'course' and batch_id is null and student_id is null)
  or (audience = 'batch' and batch_id is not null and student_id is null)
  or (audience = 'student' and batch_id is not null and student_id is not null)
);

-- Who can see a material row:
--  * admins;
--  * the course teacher and the teacher of the batch;
--  * whole-course materials: students enrolled in the course;
--  * batch materials: students in that batch;
--  * student materials: that student only.
drop policy if exists "materials for enrolled" on materials;
drop policy if exists "materials visible by audience" on materials;
create policy "materials visible by audience" on materials for select to authenticated
  using (
    is_admin_or_above()
    or exists (select 1 from courses c where c.id = materials.course_id and c.teacher_id = auth.uid())
    or (batch_id is not null and is_batch_teacher(batch_id))
    or (audience = 'course' and exists (select 1 from course_enrollments e where e.course_id = materials.course_id and e.student_id = auth.uid()))
    or (audience = 'batch' and is_batch_student(batch_id))
    or (audience = 'student' and student_id = auth.uid())
  );

-- Teachers add and manage materials for their own batches (course teachers already can, see 0004).
drop policy if exists "batch teachers manage materials" on materials;
create policy "batch teachers manage materials" on materials for all to authenticated
  using (batch_id is not null and is_batch_teacher(batch_id))
  with check (
    batch_id is not null and is_batch_teacher(batch_id)
    and course_id = (select b.course_id from batches b where b.id = batch_id)
    and audience in ('batch', 'student')
  );

-- Storage: uploads for a course folder by its teacher or by a batch teacher of that course.
drop policy if exists "materials staff upload" on storage.objects;
create policy "materials staff upload" on storage.objects for insert
  with check (
    bucket_id = 'materials' and (
      is_admin_or_above()
      or (can_teach() and exists (select 1 from courses c where c.id::text = (storage.foldername(name))[1] and c.teacher_id = auth.uid()))
      or (can_teach() and exists (select 1 from batches b where b.course_id::text = (storage.foldername(name))[1] and b.teacher_id = auth.uid()))
    )
  );

-- Storage read: a file opens only for people who can see the material row that points to it.
drop policy if exists "materials read enrolled or staff" on storage.objects;
drop policy if exists "materials read by audience" on storage.objects;
create policy "materials read by audience" on storage.objects for select to authenticated
  using (
    bucket_id = 'materials' and exists (
      select 1 from materials m
      where m.file_url = storage.objects.name
        and (
          is_admin_or_above()
          or exists (select 1 from courses c where c.id = m.course_id and c.teacher_id = auth.uid())
          or (m.batch_id is not null and is_batch_teacher(m.batch_id))
          or (m.audience = 'course' and exists (select 1 from course_enrollments e where e.course_id = m.course_id and e.student_id = auth.uid()))
          or (m.audience = 'batch' and is_batch_student(m.batch_id))
          or (m.audience = 'student' and m.student_id = auth.uid())
        )
    )
  );
