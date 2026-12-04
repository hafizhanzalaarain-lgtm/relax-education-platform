-- Let's English LMS: assessments (quizzes, assignments, grading). Run AFTER schema_v2.sql and 0002/0003.

-- 1) Answer keys must not be readable by students. Column privilege blocks direct reads of quiz_questions.answer.
revoke select (answer) on public.quiz_questions from authenticated, anon;

-- Staff read answer keys through this function only (checked against course ownership).
create or replace function get_quiz_answer_keys(p_quiz_id uuid)
returns table (question_id uuid, answer text)
language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from quizzes q join courses c on c.id = q.course_id
    where q.id = p_quiz_id
      and (is_admin_or_above() or (can_teach() and c.teacher_id = auth.uid()))
  ) then
    raise exception 'Not allowed';
  end if;
  return query select qq.id, qq.answer from quiz_questions qq where qq.quiz_id = p_quiz_id;
end;
$$;

grant execute on function get_quiz_answer_keys(uuid) to authenticated;

-- 2) Students submit attempts ONLY through this function, so scores are never trusted from the browser.
drop policy if exists "students submit attempts" on quiz_attempts;

create or replace function submit_quiz_attempt(p_quiz_id uuid, p_answers jsonb)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_quiz quizzes%rowtype;
  q record;
  v_auto numeric := 0;
  v_has_manual boolean := false;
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

  -- One attempt per student for now (attempt limits can be made per quiz later)
  if exists (select 1 from quiz_attempts where quiz_id = p_quiz_id and student_id = auth.uid()) then
    raise exception 'You have already submitted this quiz';
  end if;

  for q in select * from quiz_questions where quiz_id = p_quiz_id loop
    if q.grading_mode = 'manual' or q.type = 'short' then
      v_has_manual := true;
    elsif lower(trim(coalesce(p_answers ->> q.id::text, ''))) = lower(trim(coalesce(q.answer, ''))) then
      v_auto := v_auto + q.marks;
    end if;
  end loop;

  insert into quiz_attempts (quiz_id, student_id, answers, auto_score, status)
  values (p_quiz_id, auth.uid(), coalesce(p_answers, '{}'::jsonb), v_auto,
          case when v_has_manual then 'submitted' else 'graded' end)
  returning id into v_id;

  return v_id;
end;
$$;

grant execute on function submit_quiz_attempt(uuid, jsonb) to authenticated;

-- 3) Students can see their own attempt results (already covered by "attempts own or grader").
-- 4) Students see assignments and submit their own work (policies exist in schema_v2).
