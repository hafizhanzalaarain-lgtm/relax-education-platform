-- Let's English LMS: panel messaging rules, chat attachments, direct voice/video calls, read receipts.
-- Safe to run more than once. Run after 0018 (or after 0017 if you skip test data).

-- Who may message whom:
--  * Admins and super admins: anyone active.
--  * Teachers: admins, super admins, other teachers, and students.
--  * Students: teachers only. Students cannot message admins or other students.
create or replace function can_message(p_sender uuid, p_recipient uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1
    from profiles s, profiles r
    where s.id = p_sender
      and r.id = p_recipient
      and s.id <> r.id
      and s.is_active
      and r.is_active
      and (
        s.role in ('super_admin', 'admin')
        or (s.role = 'teacher' and r.role in ('super_admin', 'admin', 'teacher', 'student'))
        or (s.role = 'student' and r.role = 'teacher')
      )
  );
$$;

grant execute on function can_message(uuid, uuid) to authenticated;

-- Message columns: text, image, file, or call invitation. Body may be empty when a file is attached.
alter table messages add column if not exists kind text not null default 'text';
alter table messages add column if not exists attachment_path text;
alter table messages add column if not exists attachment_name text;
alter table messages add column if not exists attachment_mime text;
alter table messages add column if not exists attachment_size int;
alter table messages add column if not exists call_class_id uuid references classes(id) on delete set null;
alter table messages alter column body set default '';
alter table messages drop constraint if exists messages_body_check;
alter table messages drop constraint if exists messages_kind_check;
alter table messages add constraint messages_kind_check check (kind in ('text', 'image', 'file', 'call'));
alter table messages drop constraint if exists messages_body_len;
alter table messages add constraint messages_body_len check (char_length(body) <= 4000);

-- A direct call is a classes row. Only its two participants can open it.
drop policy if exists "call participants see call" on classes;
create policy "call participants see call" on classes for select to authenticated
  using (exists (
    select 1 from messages m
    where m.call_class_id = classes.id
      and (m.sender_id = auth.uid() or m.recipient_id = auth.uid())
  ));

-- Start a one-to-one call: creates a room and sends an invitation message to the other person.
create or replace function start_call(p_recipient uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_class uuid;
  v_name text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not can_message(auth.uid(), p_recipient) then raise exception 'You cannot call this person'; end if;

  select full_name into v_name from profiles where id = auth.uid();
  insert into classes (title, teacher_id, starts_at, duration_minutes, status)
  values ('Call with ' || coalesce(v_name, 'a contact'), auth.uid(), now(), 60, 'live')
  returning id into v_class;

  insert into messages (sender_id, recipient_id, kind, body, call_class_id)
  values (auth.uid(), p_recipient, 'call', 'Started a call', v_class);

  return v_class;
end;
$$;

grant execute on function start_call(uuid) to authenticated;

-- Private bucket for chat attachments. Path: "<sender_id>/<file>".
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat', 'chat', false, 26214400,
  array['image/png','image/jpeg','image/gif','image/webp','application/pdf',
        'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'audio/mpeg','audio/mp4','audio/ogg','audio/webm','audio/wav','video/mp4','video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "chat upload own" on storage.objects;
create policy "chat upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "chat read participants" on storage.objects;
create policy "chat read participants" on storage.objects for select to authenticated
  using (bucket_id = 'chat' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from messages m where m.attachment_path = storage.objects.name and m.recipient_id = auth.uid())
  ));

-- Live updates for messages (the page also refreshes itself as a fallback).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table messages;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
