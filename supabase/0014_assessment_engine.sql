-- Assessment engine: more question types, negative marking, attempt limits, question banks.
-- Run after 0004. Safe to run more than once.

-- 1) New question types.
alter table quiz_questions drop constraint if exists quiz_questions_type_check;
alter table quiz_questions add constraint quiz_questions_type_check
  check (type in ('mcq', 'true_false', 'yes_no', 'short', 'multi', 'fill', 'matching', 'essay', 'audio'));

-- 2) Quiz settings.
alter table quizzes add column if not exists negative_marks numeric(4, 2) not null default 0;
alter table quizzes add column if not exists attempt_limit int not null default 1;
alter table quizzes add column if not exists randomize boolean not null default false;
alter table quizzes add column if not exists results_published boolean not null default true;

-- 3) Helper: sort a JSON array of strings so two answer sets can be compared.
create or replace function sorted_json_array(j jsonb)
returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(v order by v), '[]'::jsonb)
  from jsonb_array_elements_text(coalesce(j, '[]'::jsonb)) as t(v);
$$;

-- 4) Question banks: reusable questions that staff import into any quiz.
create table if not exists question_banks (
  id uuid primary key default gen_random_uuid(),
  course_id uuid references courses(id) on delete cascade,
  name text not null,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists bank_questions (
  id uuid primary key default gen_random_uuid(),
  bank_id uuid not null references question_banks(id) on delete cascade,
  type text not null check (type in ('mcq', 'true_false', 'yes_no', 'short', 'multi', 'fill', 'matching', 'essay', 'audio')),
  prompt text not null,
  options jsonb,
  answer text,
  marks int not null default 1,
  grading_mode text not null default 'auto' check (grading_mode in ('auto', 'manual'))
);

alter table question_banks enable row level security;
alter table bank_questions enable row level security;

drop policy if exists "staff manage banks" on question_banks;
create policy "staff manage banks" on question_banks for all to authenticated
  using (is_admin_or_above() or (can_teach() and created_by = auth.uid()))
  with check (is_admin_or_above() or can_teach());

drop policy if exists "staff manage bank questions" on bank_questions;
create policy "staff manage bank questions" on bank_questions for all to authenticated
  using (is_admin_or_above() or (can_teach() and exists (select 1 from question_banks b where b.id = bank_id and b.created_by = auth.uid())))
  with check (is_admin_or_above() or (can_teach() and exists (select 1 from question_banks b where b.id = bank_id and b.created_by = auth.uid())));

-- Copy every question from a bank into a quiz, after the quiz's existing questions.
create or replace function import_bank_questions(p_quiz_id uuid, p_bank_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_count int;
begin
  if not exists (
    select 1 from quizzes q join courses c on c.id = q.course_id
    where q.id = p_quiz_id and (is_admin_or_above() or (can_teach() and c.teacher_id = auth.uid()))
  ) then
    raise exception 'Not allowed';
  end if;

  insert into quiz_questions (quiz_id, position, type, prompt, options, answer, marks, grading_mode)
  select p_quiz_id,
         (select coalesce(max(position), 0) from quiz_questions where quiz_id = p_quiz_id) + row_number() over (order by b.id),
         b.type, b.prompt, b.options, b.answer, b.marks, b.grading_mode
  from bank_questions b
  where b.bank_id = p_bank_id;

  get diagnostics v_count = row_count;
  return v_count;
end $$;

grant execute on function import_bank_questions(uuid, uuid) to authenticated;

-- 5) Grading for every type. Manual types (short, essay, audio) wait for a teacher.
create or replace function submit_quiz_attempt(p_quiz_id uuid, p_answers jsonb)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_quiz quizzes%rowtype;
  q record;
  v_auto numeric := 0;
  v_has_manual boolean := false;
  v_given text;
  v_correct boolean;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Please log in first';
  end if;

  select * into v_quiz from quizzes where id = p_quiz_id and is_published;
  if not found then
    raise exception 'This quiz is not available';
  end if;

  if not exists (select 1 from course_enrollments e where e.course_id = v_quiz.course_id and e.student_id = auth.uid()) then
    raise exception 'You are not enrolled in this course';
  end if;

  if (select count(*) from quiz_attempts where quiz_id = p_quiz_id and student_id = auth.uid()) >= coalesce(v_quiz.attempt_limit, 1) then
    raise exception 'You have used all attempts for this quiz';
  end if;

  for q in select * from quiz_questions where quiz_id = p_quiz_id loop
    if q.grading_mode = 'manual' or q.type in ('short', 'essay', 'audio') then
      v_has_manual := true;
      continue;
    end if;

    v_correct := false;
    if q.type = 'multi' then
      v_correct := sorted_json_array(p_answers -> q.id::text) = sorted_json_array(coalesce(q.answer, '[]')::jsonb);
    elsif q.type = 'matching' then
      v_correct := coalesce(p_answers -> q.id::text, '{}'::jsonb) = coalesce(q.answer, '{}')::jsonb;
    elsif q.type = 'fill' then
      v_given := lower(trim(coalesce(p_answers ->> q.id::text, '')));
      -- Accept several correct spellings separated by "|" in the answer key.
      v_correct := v_given <> '' and exists (
        select 1 from unnest(string_to_array(lower(trim(coalesce(q.answer, ''))), '|')) as a(alt)
        where trim(a.alt) = v_given
      );
    else
      v_correct := lower(trim(coalesce(p_answers ->> q.id::text, ''))) = lower(trim(coalesce(q.answer, '')));
    end if;

    if v_correct then
      v_auto := v_auto + q.marks;
    elsif coalesce(p_answers ->> q.id::text, '') <> '' or (p_answers -> q.id::text) is not null then
      -- A wrong answer loses the negative-marking amount; a skipped question does not.
      v_auto := v_auto - coalesce(v_quiz.negative_marks, 0);
    end if;
  end loop;

  insert into quiz_attempts (quiz_id, student_id, answers, auto_score, status)
  values (p_quiz_id, auth.uid(), coalesce(p_answers, '{}'::jsonb), greatest(v_auto, 0),
          case when v_has_manual then 'submitted' else 'graded' end)
  returning id into v_id;

  return v_id;
end;
$$;

grant execute on function submit_quiz_attempt(uuid, jsonb) to authenticated;
