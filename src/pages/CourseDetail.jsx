import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function CourseDetail() {
  const { courseId } = useParams();
  const { session } = useAuth();
  const userId = session?.user?.id;
  const [course, setCourse] = useState(null);
  const [enrolled, setEnrolled] = useState(false);
  const [quizzes, setQuizzes] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [mySubs, setMySubs] = useState({});
  const [drafts, setDrafts] = useState({});
  const [materials, setMaterials] = useState([]);
  const [classes, setClasses] = useState([]);
  const [notice, setNotice] = useState('');

  async function load() {
    const { data } = await supabase.from('courses').select('*').eq('id', courseId).single();
    setCourse(data ?? null);
    const { data: classRows } = await supabase.from('classes').select('id, title, starts_at')
      .eq('course_id', courseId).order('starts_at');
    setClasses(classRows ?? []);

    if (!userId) return;
    const { data: enr } = await supabase.from('course_enrollments').select('course_id')
      .eq('course_id', courseId).eq('student_id', userId).maybeSingle();
    const isEnrolled = Boolean(enr);
    setEnrolled(isEnrolled);
    if (!isEnrolled) return;

    const [qz, asg, subs, mats] = await Promise.all([
      supabase.from('quizzes').select('id, title, duration_minutes').eq('course_id', courseId).eq('is_published', true),
      supabase.from('assignments').select('id, title, instructions, due_at, max_marks').eq('course_id', courseId).order('due_at'),
      supabase.from('submissions').select('assignment_id, text_answer, marks, feedback').eq('student_id', userId),
      supabase.from('materials').select('id, title, kind, file_url').eq('course_id', courseId).order('position'),
    ]);
    setQuizzes(qz.data ?? []);
    setAssignments(asg.data ?? []);
    setMySubs(Object.fromEntries((subs.data ?? []).map((s) => [s.assignment_id, s])));
    setMaterials(mats.data ?? []);
  }

  useEffect(() => { load(); }, [courseId, userId]);

  async function enroll() {
    if (!userId) return setNotice('Please log in to enroll.');
    const { error } = await supabase.from('course_enrollments').insert({ course_id: courseId, student_id: userId });
    setNotice(error ? error.message : 'You are enrolled. Welcome!');
    load();
  }

  async function submitAssignment(a) {
    const text = (drafts[a.id] ?? mySubs[a.id]?.text_answer ?? '').trim();
    if (!text) return setNotice('Write your answer before submitting.');
    const { error } = await supabase.from('submissions').upsert(
      { assignment_id: a.id, student_id: userId, text_answer: text, submitted_at: new Date().toISOString() },
      { onConflict: 'assignment_id,student_id' },
    );
    setNotice(error ? error.message : 'Assignment submitted.');
    load();
  }

  if (!course) return <p className="container section">Loading...</p>;

  return (
    <section className="container section">
      <div className="section-head">
        <span className="pill">{course.level || 'General'}</span>
        <h2>{course.title}</h2>
        <p className="lead">{course.description}</p>
      </div>

      {!enrolled && (
        <div className="card form-card">
          <h3>{course.price > 0 ? `PKR ${course.price}` : 'Free course'}</h3>
          <p className="muted">Enroll to see classes, materials, assignments and quizzes.</p>
          <div className="form-actions">
            <button className="btn btn-primary" onClick={enroll}>{userId ? 'Enroll now' : 'Login to enroll'}</button>
          </div>
        </div>
      )}

      {enrolled && (
        <>
          <div className="card form-card">
            <h3>Live classes</h3>
            <ul className="list">
              {classes.map((c) => (
                <li key={c.id}><Link to={`/live/${c.id}`}>{c.title}</Link> · {new Date(c.starts_at).toLocaleString()}</li>
              ))}
              {!classes.length && <li>No live classes scheduled.</li>}
            </ul>
          </div>

          <div className="card form-card">
            <h3>Study materials</h3>
            <ul className="list">
              {materials.map((m) => (
                <li key={m.id}><a href={m.file_url} target="_blank" rel="noreferrer">{m.title}</a> <span className="muted small">· {m.kind}</span></li>
              ))}
              {!materials.length && <li>No materials yet.</li>}
            </ul>
          </div>

          <div className="section-stack">
            <h3>Assignments</h3>
            {assignments.map((a) => {
              const sub = mySubs[a.id];
              const overdue = a.due_at && new Date(a.due_at) < new Date();
              const locked = sub?.marks != null;
              return (
                <div className="card form-card" key={a.id}>
                  <div className="row-item">
                    <strong>{a.title}</strong>
                    <span className={`pill ${overdue ? 'warn' : ''}`}>
                      {a.due_at ? `Due ${new Date(a.due_at).toLocaleString()}` : 'No deadline'}
                    </span>
                  </div>
                  {a.instructions && <p className="muted">{a.instructions}</p>}
                  {sub?.marks != null && <p>Marks: <strong>{sub.marks}/{a.max_marks}</strong>{sub.feedback ? ` · Feedback: ${sub.feedback}` : ''}</p>}
                  <textarea
                    rows={4}
                    disabled={locked}
                    placeholder="Write your answer here"
                    defaultValue={sub?.text_answer ?? ''}
                    onChange={(e) => setDrafts({ ...drafts, [a.id]: e.target.value })}
                  />
                  <div className="form-actions">
                    {sub && !locked && <span className="muted small">Submitted. You can edit until it is graded.</span>}
                    {!locked && <button className="btn btn-primary btn-sm" onClick={() => submitAssignment(a)}>{sub ? 'Update submission' : 'Submit'}</button>}
                  </div>
                </div>
              );
            })}
            {!assignments.length && <p className="muted">No assignments yet.</p>}
          </div>

          <div className="card form-card">
            <h3>Quizzes</h3>
            <ul className="list">
              {quizzes.map((q) => (
                <li key={q.id}><Link to={`/tests/${q.id}`}>{q.title}</Link> · {q.duration_minutes} min</li>
              ))}
              {!quizzes.length && <li>No quizzes published yet.</li>}
            </ul>
          </div>
        </>
      )}

      {notice && <p className="notice">{notice}</p>}
    </section>
  );
}
