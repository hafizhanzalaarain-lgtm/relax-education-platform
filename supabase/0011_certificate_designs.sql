-- Certificate designs: admins pick a design when issuing. Three built-in styles.
-- Safe to run more than once.

alter table certificate_templates add column if not exists design text not null default 'classic'
  check (design in ('classic', 'modern', 'minimal'));

insert into certificate_templates (name, body_html, design)
select v.name, '', v.design
from (values
  ('Classic Gold', 'classic'),
  ('Modern Teal', 'modern'),
  ('Minimal', 'minimal')
) as v(name, design)
where not exists (select 1 from certificate_templates t where t.name = v.name);

-- Verification now also returns the design so the certificate page can draw it.
drop function if exists verify_certificate(text);

create or replace function verify_certificate(p_serial text)
returns table (serial text, student_name text, course_title text, issued_at timestamptz, design text)
language sql security definer stable set search_path = public as $$
  select c.serial, p.full_name, co.title, c.issued_at, coalesce(t.design, 'classic')
  from certificates c
  left join profiles p on p.id = c.student_id
  left join courses co on co.id = c.course_id
  left join certificate_templates t on t.id = c.template_id
  where upper(c.serial) = upper(trim(p_serial))
  limit 1;
$$;

grant execute on function verify_certificate(text) to anon, authenticated;
