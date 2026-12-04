-- Messaging, announcements, and English vocabulary. Safe to run more than once.

-- Staff can message anyone; students can message staff. Students cannot message each other.
create or replace function can_message(p_sender uuid, p_recipient uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from profiles s where s.id = p_sender and s.role in ('super_admin', 'admin', 'teacher'))
      or exists (select 1 from profiles r where r.id = p_recipient and r.role in ('super_admin', 'admin', 'teacher'));
$$;

-- Contacts the current user may message, with names only (no other private profile data).
create or replace function messageable_contacts()
returns table (id uuid, full_name text, role text)
language sql security definer stable set search_path = public as $$
  select p.id, p.full_name, p.role
  from profiles p
  where p.id <> auth.uid()
    and p.is_active
    and can_message(auth.uid(), p.id);
$$;

grant execute on function messageable_contacts() to authenticated;
grant execute on function can_message(uuid, uuid) to authenticated;

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references profiles(id) on delete cascade,
  recipient_id uuid not null references profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

alter table messages enable row level security;

drop policy if exists "read own messages" on messages;
create policy "read own messages" on messages for select to authenticated
  using (sender_id = auth.uid() or recipient_id = auth.uid());

drop policy if exists "send messages" on messages;
create policy "send messages" on messages for insert to authenticated
  with check (sender_id = auth.uid() and can_message(auth.uid(), recipient_id));

drop policy if exists "mark read" on messages;
create policy "mark read" on messages for update to authenticated
  using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

create table if not exists announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 160),
  body text not null,
  course_id uuid references courses(id) on delete cascade,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table announcements enable row level security;

drop policy if exists "read announcements" on announcements;
create policy "read announcements" on announcements for select to authenticated
  using (
    is_admin_or_above() or can_teach()
    or course_id is null
    or exists (select 1 from course_enrollments e where e.course_id = announcements.course_id and e.student_id = auth.uid())
  );

drop policy if exists "staff post announcements" on announcements;
create policy "staff post announcements" on announcements for insert to authenticated
  with check (is_admin_or_above() or can_teach());

drop policy if exists "staff delete announcements" on announcements;
create policy "staff delete announcements" on announcements for delete to authenticated
  using (is_admin_or_above() or (can_teach() and created_by = auth.uid()));

create table if not exists vocabulary_words (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references courses(id) on delete cascade,
  word text not null check (char_length(word) between 1 and 80),
  meaning text not null,
  example text,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table vocabulary_words enable row level security;

drop policy if exists "read vocabulary" on vocabulary_words;
create policy "read vocabulary" on vocabulary_words for select to authenticated
  using (
    course_id is null or is_admin_or_above() or can_teach()
    or exists (select 1 from course_enrollments e where e.course_id = vocabulary_words.course_id and e.student_id = auth.uid())
  );

drop policy if exists "staff manage vocabulary" on vocabulary_words;
create policy "staff manage vocabulary" on vocabulary_words for all to authenticated
  using (is_admin_or_above() or can_teach())
  with check (is_admin_or_above() or can_teach());

create table if not exists vocabulary_progress (
  student_id uuid not null references profiles(id) on delete cascade,
  word_id uuid not null references vocabulary_words(id) on delete cascade,
  learned_at timestamptz not null default now(),
  primary key (student_id, word_id)
);

alter table vocabulary_progress enable row level security;

drop policy if exists "own vocabulary progress" on vocabulary_progress;
create policy "own vocabulary progress" on vocabulary_progress for all to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());
