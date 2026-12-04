-- Let's English LMS: public gallery, contact enquiries, badges, and admin write access to site content.
-- Safe to run more than once. Run after 0019.

-- Gallery: photos, uploaded videos, and YouTube links shown on the public Gallery page.
create table if not exists gallery_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('image', 'video_file', 'youtube')),
  title text not null default '',
  storage_path text,
  url text,
  position int not null default 0,
  published boolean not null default true,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint gallery_source check (
    (kind = 'youtube' and url is not null) or (kind <> 'youtube' and storage_path is not null)
  )
);

alter table gallery_items enable row level security;

drop policy if exists "anyone sees published gallery" on gallery_items;
create policy "anyone sees published gallery" on gallery_items for select
  using (published or is_admin_or_above());

drop policy if exists "admins manage gallery" on gallery_items;
create policy "admins manage gallery" on gallery_items for all to authenticated
  using (is_admin_or_above()) with check (is_admin_or_above());

-- Public bucket for gallery files (images and short videos). Only admins can write.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gallery', 'gallery', true, 52428800,
  array['image/png','image/jpeg','image/gif','image/webp','video/mp4','video/webm'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "gallery admin upload" on storage.objects;
create policy "gallery admin upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'gallery' and is_admin_or_above());

drop policy if exists "gallery admin delete" on storage.objects;
create policy "gallery admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'gallery' and is_admin_or_above());

-- Contact enquiries from the public Contact page. Anyone can send one; only staff can read them.
create table if not exists contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  email text check (email is null or char_length(email) <= 254),
  phone text check (phone is null or char_length(phone) <= 40),
  message text not null check (char_length(message) between 5 and 2000),
  handled boolean not null default false,
  created_at timestamptz not null default now()
);

alter table contact_messages enable row level security;

drop policy if exists "anyone sends enquiry" on contact_messages;
create policy "anyone sends enquiry" on contact_messages for insert to anon, authenticated
  with check (true);

drop policy if exists "admins read enquiries" on contact_messages;
create policy "admins read enquiries" on contact_messages for select to authenticated
  using (is_admin_or_above());

drop policy if exists "admins update enquiries" on contact_messages;
create policy "admins update enquiries" on contact_messages for update to authenticated
  using (is_admin_or_above()) with check (is_admin_or_above());

drop policy if exists "admins delete enquiries" on contact_messages;
create policy "admins delete enquiries" on contact_messages for delete to authenticated
  using (is_admin_or_above());

-- Badges: admins create them and award them to students. Students see their own.
create table if not exists badges (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 80),
  description text not null default '',
  icon text not null default '🏅',
  color text not null default '#7C3AED',
  created_at timestamptz not null default now()
);

create table if not exists student_badges (
  badge_id uuid not null references badges(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade,
  awarded_by uuid references profiles(id) on delete set null,
  awarded_at timestamptz not null default now(),
  primary key (badge_id, student_id)
);

alter table badges enable row level security;
alter table student_badges enable row level security;

drop policy if exists "anyone reads badges" on badges;
create policy "anyone reads badges" on badges for select to authenticated using (true);

drop policy if exists "admins manage badges" on badges;
create policy "admins manage badges" on badges for all to authenticated
  using (is_admin_or_above()) with check (is_admin_or_above());

drop policy if exists "students read own badges" on student_badges;
create policy "students read own badges" on student_badges for select to authenticated
  using (student_id = auth.uid() or is_admin_or_above());

drop policy if exists "admins award badges" on student_badges;
create policy "admins award badges" on student_badges for all to authenticated
  using (is_admin_or_above()) with check (is_admin_or_above());

-- Site content (page blocks, admission, homepage) is written by admins as well as the super admin.
drop policy if exists "admins write site content" on settings;
create policy "admins write site content" on settings for all to authenticated
  using (is_admin_or_above() and key in ('page_blocks', 'admission', 'homepage'))
  with check (is_admin_or_above() and key in ('page_blocks', 'admission', 'homepage'));
