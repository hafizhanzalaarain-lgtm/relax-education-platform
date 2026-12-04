-- Certificates: public verification by serial number (no login needed, no private data exposed).
-- Safe to run more than once.

create or replace function verify_certificate(p_serial text)
returns table (serial text, student_name text, course_title text, issued_at timestamptz)
language sql security definer stable set search_path = public as $$
  select c.serial, p.full_name, co.title, c.issued_at
  from certificates c
  left join profiles p on p.id = c.student_id
  left join courses co on co.id = c.course_id
  where upper(c.serial) = upper(trim(p_serial))
  limit 1;
$$;

grant execute on function verify_certificate(text) to anon, authenticated;

-- Staff issue certificates to enrolled students only (one per student per course).
create or replace function issue_certificate(p_course_id uuid, p_student_id uuid, p_template_id uuid default null)
returns text
language plpgsql security definer set search_path = public as $$
declare v_serial text;
begin
  if not is_admin_or_above() then
    raise exception 'Only admins can issue certificates';
  end if;
  if not exists (select 1 from course_enrollments where course_id = p_course_id and student_id = p_student_id) then
    raise exception 'Student is not enrolled in this course';
  end if;
  if exists (select 1 from certificates where course_id = p_course_id and student_id = p_student_id) then
    raise exception 'Certificate already issued for this student and course';
  end if;
  insert into certificates (student_id, course_id, template_id, issued_by)
  values (p_student_id, p_course_id, p_template_id, auth.uid())
  returning serial into v_serial;
  return v_serial;
end $$;

grant execute on function issue_certificate(uuid, uuid, uuid) to authenticated;
