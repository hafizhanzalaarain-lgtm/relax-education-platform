-- Let's English LMS: @usernames and connections. People find each other by @username, never by phone number.
-- Safe to run more than once. Run after 0020.

-- 1) Usernames: 3-30 characters, lower case letters, digits and underscore. Unique.
alter table profiles add column if not exists username text;
alter table profiles drop constraint if exists profiles_username_format;
alter table profiles add constraint profiles_username_format check (username is null or username ~ '^[a-z0-9_]{3,30}$');
create unique index if not exists profiles_username_key on profiles (username);

create or replace function make_username(p_name text, p_id uuid)
returns text language sql immutable as $$
  select left(
    coalesce(nullif(lower(regexp_replace(coalesce(p_name, ''), '[^a-zA-Z0-9]', '', 'g')), ''), 'user'), 20
  ) || substr(replace(p_id::text, '-', ''), 1, 6);
$$;

-- Fill usernames for existing people.
update profiles set username = make_username(full_name, id) where username is null;

-- New people get one automatically.
create or replace function set_default_username()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.username is null then
    new.username := make_username(new.full_name, new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_default_username on profiles;
create trigger profiles_default_username before insert on profiles
  for each row execute function set_default_username();

-- Change my own username (the user chooses it once here; it must be unique).
create or replace function set_my_username(p_username text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_name text := lower(trim(both from coalesce(p_username, '')));
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  v_name := regexp_replace(v_name, '^@', '');
  if v_name !~ '^[a-z0-9_]{3,30}$' then
    raise exception 'Username must be 3 to 30 letters, numbers or underscore';
  end if;
  begin
    update profiles set username = v_name where id = auth.uid();
  exception when unique_violation then
    raise exception 'That username is taken. Try another.';
  end;
  return v_name;
end;
$$;

grant execute on function set_my_username(text) to authenticated;

-- 2) Connections: two people are connected when one added the other. Messaging needs a connection.
create table if not exists connections (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references profiles(id) on delete cascade,
  user_b uuid not null references profiles(id) on delete cascade,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (user_a <> user_b)
);

create unique index if not exists connections_pair_key
  on connections (least(user_a, user_b), greatest(user_a, user_b));

alter table connections enable row level security;

drop policy if exists "see own connections" on connections;
create policy "see own connections" on connections for select to authenticated
  using (user_a = auth.uid() or user_b = auth.uid() or is_admin_or_above());

-- Allowed connections:
--  * Admins and super admins can connect with anyone.
--  * Teachers can connect with students, teachers, admins and super admins.
--  * Students can connect with teachers. A student can reach an admin only when the admin added them.
--  * Students cannot connect with other students.
create or replace function connection_allowed(p_role text, p_other_role text)
returns boolean language sql immutable as $$
  select case
    when p_role in ('super_admin', 'admin') then true
    when p_role = 'teacher' then p_other_role in ('student', 'teacher', 'admin', 'super_admin')
    when p_role = 'student' then p_other_role = 'teacher'
    else false
  end;
$$;

-- Add a person by @username. Returns the connection id (existing or new).
create or replace function add_contact(p_username text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_me profiles;
  v_other profiles;
  v_existing uuid;
  v_new uuid;
  v_name text := regexp_replace(lower(trim(both from coalesce(p_username, ''))), '^@', '');
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into v_me from profiles where id = auth.uid();
  if v_me.is_active is not true then raise exception 'Your account is not active'; end if;

  select * into v_other from profiles where username = v_name and is_active;
  if v_other.id is null then raise exception 'No active user with username @%', v_name; end if;
  if v_other.id = v_me.id then raise exception 'You cannot add yourself'; end if;

  select id into v_existing from connections
    where (user_a = v_me.id and user_b = v_other.id) or (user_a = v_other.id and user_b = v_me.id);
  if v_existing is not null then return v_existing; end if;

  if not connection_allowed(v_me.role, v_other.role) then
    if v_me.role = 'student' and v_other.role in ('admin', 'super_admin') then
      raise exception 'Only the admin can add you. Ask the admin to add your @username.';
    end if;
    raise exception 'You cannot connect with this person';
  end if;

  insert into connections (user_a, user_b, created_by) values (v_me.id, v_other.id, v_me.id)
  returning id into v_new;
  return v_new;
end;
$$;

grant execute on function add_contact(text) to authenticated;

-- Remove a connection that I am part of.
create or replace function remove_contact(p_user uuid)
returns void language sql security definer set search_path = public as $$
  delete from connections
  where (user_a = auth.uid() and user_b = p_user)
     or (user_b = auth.uid() and user_a = p_user);
$$;

grant execute on function remove_contact(uuid) to authenticated;

-- Messaging needs an existing connection, and both accounts active.
create or replace function can_message(p_sender uuid, p_recipient uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from connections c
    join profiles a on a.id = c.user_a
    join profiles b on b.id = c.user_b
    where ((c.user_a = p_sender and c.user_b = p_recipient) or (c.user_a = p_recipient and c.user_b = p_sender))
      and a.is_active and b.is_active
  );
$$;

grant execute on function can_message(uuid, uuid) to authenticated;

-- My contacts: name, @username and role only. No phone numbers or emails.
drop function if exists messageable_contacts();
create function messageable_contacts()
returns table (id uuid, full_name text, username text, role text)
language sql security definer stable set search_path = public as $$
  select p.id, p.full_name, p.username, p.role
  from connections c
  join profiles p on p.id = case when c.user_a = auth.uid() then c.user_b else c.user_a end
  where (c.user_a = auth.uid() or c.user_b = auth.uid())
    and p.is_active
  order by p.full_name;
$$;

grant execute on function messageable_contacts() to authenticated;

-- Look up a person by @username before adding (name and role only).
create or replace function find_user(p_username text)
returns table (id uuid, full_name text, username text, role text)
language sql security definer stable set search_path = public as $$
  select p.id, p.full_name, p.username, p.role
  from profiles p
  where p.username = regexp_replace(lower(trim(both from coalesce(p_username, ''))), '^@', '')
    and p.is_active
    and p.id <> auth.uid();
$$;

grant execute on function find_user(text) to authenticated;
