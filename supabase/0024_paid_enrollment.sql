-- Let's English LMS: paid courses are enrolled only through an approved payment.
-- Safe to run more than once. Run after 0023.

-- Students may enroll themselves only in published FREE courses. Paid courses go through create_payment + approval.
drop policy if exists "students self enroll" on course_enrollments;
drop policy if exists "students enroll free courses" on course_enrollments;
create policy "students enroll free courses" on course_enrollments for insert to authenticated
  with check (
    student_id = auth.uid()
    and exists (select 1 from courses c where c.id = course_id and c.is_published and coalesce(c.price, 0) = 0)
  );

-- Staff (batch assignment, admin tools) may add enrollments directly.
drop policy if exists "staff add enrollment" on course_enrollments;
create policy "staff add enrollment" on course_enrollments for insert to authenticated
  with check (is_admin_or_above());
