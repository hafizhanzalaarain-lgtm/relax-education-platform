# Let's English LMS: build plan

Stack: React (Vite) + Supabase (Postgres, Auth, Storage, Realtime). Live classes are built in-house (WebRTC with Supabase Realtime for signaling). No third-party meeting service is used.

## Roles
| Role | Access |
|---|---|
| Super Admin | Everything. Creates and manages Admins, Teachers and Students. Turns the teacher panel on or off. Controls settings and CMS. |
| Admin | Manages Teachers, Students, courses, classes, assignments, quizzes and certificates. Cannot touch Super Admin accounts or critical settings. Does teacher work when the teacher panel is off. |
| Teacher | Only when the teacher panel is on. Manages own courses, materials, classes, assignments, quizzes, grading and certificates (if allowed). |
| Student | Enrolls, attends classes, reads materials, submits assignments, takes quizzes, downloads certificates, sees progress. |

Roles are enforced in the database (Row Level Security and a trigger in `supabase/schema_v2.sql`), not only in the UI.

## Phase 1: core (in progress)
- [x] Database schema with roles, RLS and role-change guard (`supabase/schema_v2.sql`). Not yet tested on a live project.
- [ ] Auth screens: login, register, forgot password (Supabase Auth)
- [ ] Super Admin and Admin panels: manage users, teacher toggle, settings
- [ ] Course CRUD and enrollment
- [ ] Study materials upload (Supabase Storage)
- [ ] Assignments with file upload, deadlines and manual grading
- [ ] Quizzes: MCQ, true/false, yes/no, short answer, audio and video per question, auto and manual grading
- [ ] Student dashboard: progress, results, attendance

## Phase 2
- [ ] In-house live classes: scheduling, WebRTC audio and video, screen share, whiteboard, chat, attendance.
  Peer-to-peer mesh works well for small classes. Larger classes need our own media server later.
- [ ] Block-based CMS: pages, hero, text, banner, course list, FAQ, footer blocks. Edited from the admin panel.
- [ ] Certificates: templates, auto-issue on completion, downloadable PDF.

## Phase 3
- [ ] Notifications: in-app (done in schema) and email (needs an email provider key)
- [ ] Payment-ready hooks (`courses.price` exists; gateway not connected)
- [ ] Mobile-friendly polish, search and filters for courses
- [ ] Admin training guide

## Things needed from the client
- Supabase project (URL and anon key). Service-role key stays in the hosting environment only, never in the repo.
- Email provider credentials for notifications and password reset emails, when Phase 3 starts.
- Creating Admin accounts needs an auth user first. Use the Supabase dashboard or a Super Admin invite flow (built in Phase 1).

## Setup order (fresh Supabase project)
1. Run `supabase/schema_v2.sql` in the SQL editor.
2. Register your account on the site.
3. In the SQL editor, run the last line of `schema_v2.sql` with your email to make yourself Super Admin.
