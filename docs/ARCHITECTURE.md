# Let's English LMS: architecture, permissions and module plan

Source spec: "Master Development Prompt — Let's English LMS" (uploaded December 2026).
This document is the pre-implementation plan the spec asks for. Status is marked honestly:
- **Done**: working in code and committed (not yet tested on a live Supabase project)
- **Partial**: some of it exists, the rest is still to do
- **Planned**: designed here, not started

## 1. Architecture

| Layer | Choice | Status |
|---|---|---|
| Frontend | React + Vite, React Router | Done (basic) |
| Auth | Supabase Auth (email + password) | Done (login, register, teacher login, setup) |
| Database | Supabase Postgres with Row Level Security | Partial (phase 1 schema) |
| Server logic | Supabase RPC functions and triggers; Edge Functions for email, payments, meeting tokens | Partial (RPC and triggers done, Edge Functions planned) |
| File storage | Supabase Storage (private buckets, signed URLs) | Planned |
| Realtime | Supabase Realtime (chat, notifications, meeting signaling) | Planned |
| Live meetings | Own WebRTC system (see section 4) | Planned |
| Email | Provider to be chosen (see section 7) | Planned |
| Hosting | Frontend on Hostinger; Supabase managed; media server on a VPS | Planned for media server |

Rule from the spec: permissions are checked on the server (RLS and RPC), never only in the UI.

## 2. Permission matrix

Legend: ✅ allowed, ❌ not allowed, 🔸 only if the setting or permission is on

| Action | Super Admin | Admin | Teacher (panel on) | Teacher (panel off) | Student |
|---|---|---|---|---|---|
| Create / suspend Admins | ✅ | ❌ | ❌ | ❌ | ❌ |
| Create / suspend Teachers, Students | ✅ | ✅ | ❌ | ❌ | ❌ |
| Change role of Admin / Super Admin | ✅ | ❌ | ❌ | ❌ | ❌ |
| Turn Teacher Panel on / off | ✅ | ❌ | ❌ | ❌ | ❌ |
| Manage payments, system settings, integrations | ✅ | ❌ | ❌ | ❌ | ❌ |
| Manage courses (own) | ✅ | ✅ | ✅ | ❌ | ❌ |
| Manage courses (all) | ✅ | ✅ | ❌ | ❌ | ❌ |
| Upload materials | ✅ | ✅ | ✅ (own courses) | ❌ | ❌ |
| Schedule live classes | ✅ | ✅ | ✅ (own) | Admin does it | ❌ |
| Join live class | ✅ | ✅ | ✅ | Admin does it | ✅ (enrolled) |
| Create assignments and quizzes | ✅ | ✅ | ✅ (own) | Admin does it | ❌ |
| Grade submissions | ✅ | ✅ | ✅ (own) | Admin does it | ❌ |
| Issue certificates | ✅ | ✅ | 🔸 (if allowed) | Admin does it | ❌ |
| Edit CMS / website | ✅ | 🔸 (authorized sections) | ❌ | ❌ | ❌ |
| Send announcements | ✅ | ✅ | ✅ (own courses) | Admin does it | ❌ |
| View audit logs | ✅ | ❌ | ❌ | ❌ | ❌ |
| Own profile, submissions, results | ✅ | ✅ | ✅ | ✅ | ✅ |

Gap to close: the spec asks for **custom roles and per-permission toggles**. Schema v2 uses fixed roles only. Planned: a `permissions` table and `role_permissions` table, checked by one helper function (`has_permission('courses.manage')`), so RLS policies read permission names instead of role names.

## 3. Module breakdown

### A. Accounts and access
- Login, register, logout: **Done**
- Email verification and forgot / reset password: Planned (Supabase Auth flows + email templates)
- Super Admin bootstrap (one-time): **Done**
- Account create / edit / suspend / delete (Super Admin, Admin): **Partial** (role and enable/disable done; create and delete planned, needs Edge Function with service role)
- Session and device management, 2FA, OTP login: Planned
- Audit logs: Planned (table plus trigger on role and settings changes)

### B. Courses and classes
- Course CRUD and publish: **Partial** (create and publish done; edit, delete, thumbnail planned)
- Categories, subcategories, levels: Planned (level text exists; categories table not yet)
- Modules, chapters, lessons: Planned
- Batches: Planned
- Enrollment (self-enroll for free courses, manual by staff): **Partial** (table and policy done, UI planned)
- Prerequisites, completion rules, duplication, archiving: Planned
- Scheduled publishing: Planned (`publish_at` column)

### C. Materials and recordings
- Upload PDFs, videos, audio, documents, images: Planned (Storage buckets)
- Download control per material: Planned
- Recorded lectures (playback, access rules, retention): Planned with section 4

### D. Assessments
- MCQ, true/false, yes/no, short answer: **Partial** (schema and student UI from earlier version; v2 UI planned)
- Multiple-answer, fill-in-the-blank, matching, essay, audio-based, speaking: Planned (schema: extend `type` check and `options` shape)
- Question banks, randomization, timers, attempt limits: Planned
- Auto and manual grading, passing marks, negative marking: Partial (`grading_mode` column exists; negative marking planned)
- Assignments with file upload and deadlines, late rules: Partial (schema done; upload UI planned)
- Teacher feedback, result publishing, result cards, analytics: Planned

### E. Certificates
- Templates with drag-and-drop designer: Planned (template body stored as HTML/JSON)
- Auto-issue on completion, manual approval, revoke and reissue: Planned (`certificates` table exists; status column needed)
- PDF generation and QR code: Planned (Edge Function)
- Public verification page by serial: Planned (public RPC by serial only, no personal data beyond name and course)

### F. CMS (block-based)
- Pages, blocks, visibility, public read: **Partial** (tables and policies done; no editor UI)
- Drag-and-drop editor, live preview, revisions, SEO fields, media library: Planned
- Header, footer, banners, testimonials, FAQ, pricing, blog: Planned as block types
- Global colors, typography, logo, favicon: Planned (`settings` table keys)
- Frontend reads all content from CMS: Planned (the current home page is still hardcoded and must move to CMS)

### G. Communication and notifications
- In-app notifications: **Partial** (table done; bell UI planned)
- Email, web push, SMS and WhatsApp hooks: Planned
- Notification templates and user preferences: Planned
- Messaging (student-teacher, batch groups, forums): Planned (Realtime)

### H. Payments
- Free and paid courses: **Partial** (`price` column)
- Purchases, subscriptions, coupons, scholarships, invoices, refunds: Planned
- Manual payment approval (first step): Planned
- Pakistani gateways (JazzCash, Easypaisa, bank transfer) and international gateways: Planned behind a payment adapter. Needs merchant accounts from the client.

### I. Analytics and reporting
- Dashboards with charts: Planned
- Exports (PDF, Excel, CSV): Planned (Edge Function)
- Rule from the spec: no hardcoded statistics. Every number comes from the database.

### J. Live meetings and virtual classroom
See section 4.

### K. Security and operations
- RLS on all tables: **Done** (schema v2)
- Role guard trigger (no self-promotion): **Done**
- Rate limiting, brute-force protection: Supabase Auth defaults for now; more planned
- Secure uploads (type and size checks, private buckets): Planned
- Backups and restore test: Planned (Supabase backups plus documented restore drill)
- Load testing and capacity validation: Planned for the media server

## 4. Live meetings: infrastructure plan

Requirement from the spec: our own system, no Zoom, Meet or Teams. Open-source infrastructure may be used under our own UI and logic.

### Phase 2a: classroom with peer-to-peer WebRTC (small classes)
- Signaling over Supabase Realtime channels (one channel per class room)
- STUN from a public provider; TURN for users behind strict networks (coturn on the VPS)
- Mesh topology: every participant connects to every other. Works well up to about 4 to 6 video participants.
- Features in this stage: camera and mic controls, screen share, chat, raise hand, attendance from join and leave events, waiting room (teacher admits), host controls (mute, remove, lock).

### Phase 2b: SFU media server (large classes, recordings, scale)
- Media server: **mediasoup** (open-source Node.js SFU) running on a VPS. Our own signaling server (Node.js, WebSocket) sits in front of it.
- TURN: coturn on the same or a separate VPS.
- Recording: server-side recorder (process a mediasoup consumer and write files to storage).
- Horizontal scaling: several media workers per server; a room is pinned to one server. More servers for more rooms.
- Capacity: must be measured with a load test (for example, 100 participants in 10 rooms). Numbers are not promised before that test.
- Virtual backgrounds and blur run in the browser (MediaPipe or similar).

### What the client must provide for this
- A VPS (for example 4 vCPU, 8 GB RAM to start) with a public IP and open UDP ports for media
- A domain for the media server and TURN (for example `media.letsenglish.example`) and an SSL certificate
- Budget for bandwidth. Video uses a lot of it, and it is the main running cost.

## 5. API structure

- **Database access**: Supabase REST for CRUD, always through RLS policies.
- **RPC functions** (Postgres, `security definer`, checks permissions inside): setup, role claim, enrollment, quiz submit and auto-grade, certificate issue.
- **Edge Functions** (Deno, server-side secrets): user create and delete by admin, email sending, PDF certificates, analytics export, payment webhooks, meeting room token (short-lived, signed).
- **Realtime channels**: `class:<id>` for meetings, `chat:<thread>` for messages, `notifications:<user>` for alerts.
- **Public endpoints** (no login): course listing, CMS published pages, certificate verification by serial.
- API documentation: planned as an OpenAPI file generated from the RPC and Edge Function list.

## 6. Build order (phases)

| Phase | Contents | Status |
|---|---|---|
| 0 | Repo, hosting setup, schema v2, Super Admin bootstrap, login, role guard | Done |
| 1 | Admin panel (users, courses, teacher toggle); student course pages; materials; assignments; quizzes (basic types); progress; dashboard | In progress |
| 2a | Classroom (mesh WebRTC), attendance, CMS editor and public pages, certificates (basic) | Planned |
| 2b | Media server (mediasoup), recordings, full certificate designer and verification | Planned |
| 3 | Communication (messages, forums), notifications (email, push), payments, analytics and exports, audit logs, custom roles, English learning modules (vocabulary, pronunciation, speaking) | Planned |
| 4 | Load testing, security review, backup drill, documentation (install guide, user manuals, API docs), production launch | Planned |

## 7. Decisions and inputs needed from the client

1. **Meeting approach**: is Phase 2a (mesh, fast to build, small classes) plus Phase 2b (mediasoup server, scales) acceptable? Phase 2b needs a VPS.
2. **Email provider** for verification, reset and notifications (for example Resend, Brevo, or SMTP from the domain).
3. **Payment gateways** to support first (JazzCash, Easypaisa, bank transfer, international card) and whether the first version uses manual approval only.
4. **Domain and hosting** for the frontend, Supabase project, and media server.
5. **Scope priority** within phase 1 and 2 if timelines are tight.
6. **Brand assets**: logo, favicon, colors, fonts (the CMS needs them to be configurable anyway).

## 8. Spec items still to confirm with the client
- "Automatic reconnection" and "adaptive video quality" are part of Phase 2b and need the SFU.
- "Load testing" and "capacity" results can only be stated after the test on the real server.
- "Production-ready" is reached after the Phase 4 checklist, not before.
