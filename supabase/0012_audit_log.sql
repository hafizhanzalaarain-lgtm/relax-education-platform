-- Audit log: who changed what, and when. Written only by triggers; readable by Super Admin.
-- Safe to run more than once.

create table if not exists audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor uuid,
  action text not null,
  table_name text not null,
  row_id text,
  details jsonb
);

alter table audit_log enable row level security;

drop policy if exists "super admin reads audit" on audit_log;
create policy "super admin reads audit" on audit_log for select
  to authenticated using (is_super_admin());

create or replace function audit_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log (actor, action, table_name, row_id, details)
  values (
    auth.uid(),
    TG_OP,
    TG_TABLE_NAME,
    coalesce(to_jsonb(new)->>'id', to_jsonb(new)->>'key'),
    jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new))
  );
  return new;
end $$;

drop trigger if exists audit_profiles on profiles;
create trigger audit_profiles after update on profiles for each row
  when (old.role is distinct from new.role or old.is_active is distinct from new.is_active)
  execute function audit_change();

drop trigger if exists audit_certificates on certificates;
create trigger audit_certificates after insert on certificates for each row
  execute function audit_change();

drop trigger if exists audit_admissions on admissions;
create trigger audit_admissions after update on admissions for each row
  when (old.status is distinct from new.status)
  execute function audit_change();

drop trigger if exists audit_courses on courses;
create trigger audit_courses after update on courses for each row
  when (old.is_published is distinct from new.is_published)
  execute function audit_change();

drop trigger if exists audit_settings on settings;
create trigger audit_settings after insert or update on settings for each row
  execute function audit_change();
