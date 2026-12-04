-- Let's English LMS: private file storage for course materials and assignment submissions.
-- Run after 0005. Files are private; the app creates short-lived signed links to open them.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('materials', 'materials', false, 104857600,
   array['application/pdf', 'video/mp4', 'video/webm', 'audio/mpeg', 'audio/mp4', 'audio/wav',
         'image/png', 'image/jpeg', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
         'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/msword']),
  ('submissions', 'submissions', false, 20971520,
   array['application/pdf', 'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/webm', 'video/mp4', 'video/webm',
         'image/png', 'image/jpeg', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Safe to run more than once: remove these policies first if an earlier run created them.
drop policy if exists "materials read enrolled or staff" on storage.objects;
drop policy if exists "materials staff upload" on storage.objects;
drop policy if exists "materials staff delete" on storage.objects;
drop policy if exists "submissions read own or staff" on storage.objects;
drop policy if exists "submissions student upload own" on storage.objects;
drop policy if exists "submissions student replace own" on storage.objects;

-- Materials: path is "<course_id>/<file>".
create policy "materials read enrolled or staff" on storage.objects for select
  using (
    bucket_id = 'materials' and (
      is_admin_or_above()
      or exists (select 1 from course_enrollments e
                 where e.course_id::text = (storage.foldername(name))[1] and e.student_id = auth.uid())
      or exists (select 1 from courses c
                 where c.id::text = (storage.foldername(name))[1] and c.teacher_id = auth.uid())
    )
  );

create policy "materials staff upload" on storage.objects for insert
  with check (
    bucket_id = 'materials' and (
      is_admin_or_above()
      or (can_teach() and exists (select 1 from courses c
                                  where c.id::text = (storage.foldername(name))[1] and c.teacher_id = auth.uid()))
    )
  );

create policy "materials staff delete" on storage.objects for delete
  using (
    bucket_id = 'materials' and (
      is_admin_or_above()
      or (can_teach() and exists (select 1 from courses c
                                  where c.id::text = (storage.foldername(name))[1] and c.teacher_id = auth.uid()))
    )
  );

-- Submissions: path is "<student_id>/<assignment_id>/<file>". Students write their own folder only.
create policy "submissions read own or staff" on storage.objects for select
  using (
    bucket_id = 'submissions' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or is_admin_or_above()
      or can_teach()
    )
  );

create policy "submissions student upload own" on storage.objects for insert
  with check (bucket_id = 'submissions' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "submissions student replace own" on storage.objects for update
  using (bucket_id = 'submissions' and (storage.foldername(name))[1] = auth.uid()::text);
