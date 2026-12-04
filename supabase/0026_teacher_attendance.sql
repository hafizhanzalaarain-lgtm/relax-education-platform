-- Let's English LMS: batch teachers mark attendance for their own batch classes.
-- Safe to run more than once. Run after 0025.

drop policy if exists "batch teachers manage attendance" on class_attendance;
create policy "batch teachers manage attendance" on class_attendance for all to authenticated
  using (exists (select 1 from classes c where c.id = class_attendance.class_id and c.batch_id is not null and is_batch_teacher(c.batch_id)))
  with check (exists (select 1 from classes c where c.id = class_attendance.class_id and c.batch_id is not null and is_batch_teacher(c.batch_id)));
