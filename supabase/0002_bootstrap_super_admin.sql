-- Let's English LMS: first Super Admin bootstrap.
-- Run AFTER schema_v2.sql. Safe to run once; it only allows a claim while no Super Admin exists.

-- Replace the guard so the very first user can claim Super Admin on their own row.
create or replace function guard_profile_changes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Trusted SQL editor / service role (no logged-in user): allow
  if auth.uid() is null then
    return new;
  end if;

  -- Bootstrap: the first Super Admin may claim the role on their own row, only while none exists
  if tg_op = 'UPDATE'
     and new.role = 'super_admin' and old.role <> 'super_admin'
     and new.id = auth.uid()
     and not exists (select 1 from profiles where role = 'super_admin') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- New accounts can never be created with an elevated role from the client
    if new.role <> 'student' and not is_super_admin() then
      raise exception 'Only Super Admin can assign roles';
    end if;
    return new;
  end if;

  if new.role is distinct from old.role then
    if not is_super_admin() then
      if not is_admin_or_above() then
        raise exception 'Only admins can change roles';
      end if;
      if old.role in ('super_admin', 'admin') or new.role in ('super_admin', 'admin') then
        raise exception 'Only Super Admin can change admin or super admin accounts';
      end if;
    end if;
  end if;

  if new.is_active is distinct from old.is_active and not is_admin_or_above() then
    raise exception 'Only admins can deactivate accounts';
  end if;

  return new;
end;
$$;

-- Is the first Super Admin already set up? (callable before login, so the setup page can check)
create or replace function super_admin_exists() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from profiles where role = 'super_admin');
$$;

grant execute on function super_admin_exists() to anon, authenticated;

-- Logged-in user claims the Super Admin role. Works once only.
create or replace function claim_first_super_admin() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Please log in first';
  end if;

  -- Serialize concurrent claims
  perform pg_advisory_xact_lock(42);

  if exists (select 1 from profiles where role = 'super_admin') then
    raise exception 'A Super Admin already exists';
  end if;

  update profiles set role = 'super_admin', is_active = true where id = auth.uid();
  if not found then
    raise exception 'Profile not found for this account';
  end if;
end;
$$;

grant execute on function claim_first_super_admin() to authenticated;
