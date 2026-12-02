# Relax International Online Academy

React (Vite) frontend with Supabase as the database and auth.

## 1. Supabase setup
1. Create a project at supabase.com.
2. Open SQL Editor, paste `supabase/schema.sql`, and run it.
3. Go to Project Settings > API. Copy the **Project URL** and the **anon public** key.
4. Make your own account an admin: register on the site first, then run the last SQL line in `schema.sql` with your email.

## 2. Hosting environment variables
Set these in your hosting panel (not in the code):

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | your Supabase Project URL |
| `VITE_SUPABASE_ANON_KEY` | your anon public key |

Build command: `npm run build`. Output folder: `dist`.

Also set the site to a single-page app: unknown routes should serve `index.html`.

## Features
- Home page, courses, and course details (live classes, assignments, tests)
- Online admission form (saved to Supabase)
- Register and login (Supabase Auth)
- Student dashboard with test results
- Timed tests: MCQ, true/false, yes/no, and short answers, with audio or video per question
- Teacher panel: create courses, tests, and questions
- Live class room (temporary: Jitsi embed)

## Planned next steps
- Own live-meeting server (LiveKit) with whiteboard and presentation sharing
- Assignment uploads with Supabase Storage
- Manual grading for short answers
