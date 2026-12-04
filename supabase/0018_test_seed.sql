-- TEST DATA ONLY. Creates one sample English course, one batch, and one sample quiz so every
-- panel has something to show during testing. Safe to run more than once.
-- To remove everything: run supabase/0018_test_seed_remove.sql
-- Batch teacher: the first profile with role 'teacher' (create a teacher account first from Users & Roles).

insert into courses (id, title, description, level, price, is_published)
values (
  '00000000-0000-4000-8000-000000000001',
  'English Speaking (TEST)',
  'Sample course for testing. Delete after testing.',
  'Beginner', 0, true
)
on conflict (id) do nothing;

insert into batches (id, course_id, name, teacher_id, capacity, status)
values (
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000001',
  'Batch 1 (TEST)',
  (select id from profiles where role = 'teacher' order by created_at limit 1),
  25, 'active'
)
on conflict (id) do nothing;

insert into quizzes (id, course_id, title, duration_minutes, pass_marks, is_published)
values (
  '00000000-0000-4000-8000-000000000003',
  '00000000-0000-4000-8000-000000000001',
  'Quick grammar check (TEST)', 10, 2, true
)
on conflict (id) do nothing;

insert into quiz_questions (id, quiz_id, position, type, prompt, options, answer, marks, grading_mode)
values
  ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000003', 1, 'mcq',
   'Choose the correct sentence.', '["She goes to school.", "She go to school.", "She going to school."]',
   'She goes to school.', 1, 'auto'),
  ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000003', 2, 'true_false',
   '"Good" is a noun.', '["True", "False"]', 'False', 1, 'auto'),
  ('00000000-0000-4000-8000-000000000013', '00000000-0000-4000-8000-000000000003', 3, 'short',
   'Write the past tense of "eat".', null, 'ate', 1, 'auto')
on conflict (id) do nothing;
