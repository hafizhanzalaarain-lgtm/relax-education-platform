import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { FileQuestion } from '../../components/icons.js';

// Student tests and results: published quizzes of the courses this student is enrolled in,
// with their own attempts. Scores come from quiz_attempts (auto + manual when graded).
export default function StudentTests() {
  const { session } = useAuth();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session) return;
    let alive = true;
    (async () => {
      try {
        const uid = session.user.id;
        const { data: enr, error: e1 } = await supabase.from('course_enrollments').select('course_id').eq('student_id', uid);
        if (e1) throw e1;
        const courseIds = (enr ?? []).map((r) => r.course_id);
        if (!courseIds.length) { if (alive) setItems([]); return; }

        const { data: quizzes, error: e2 } = await supabase.from('quizzes')
          .select('id, title, duration_minutes, pass_marks, results_published, courses(title)')
          .in('course_id', courseIds)
          .eq('is_published', true)
          .order('created_at', { ascending: false });
        if (e2) throw e2;

        const qIds = (quizzes ?? []).map((q) => q.id);
        let attempts = [];
        if (qIds.length) {
          const { data: a, error: e3 } = await supabase.from('quiz_attempts')
            .select('id, quiz_id, auto_score, manual_score, status, submitted_at')
            .eq('student_id', uid)
            .in('quiz_id', qIds)
            .order('submitted_at', { ascending: false });
          if (e3) throw e3;
          attempts = a ?? [];
        }

        const rows = (quizzes ?? []).map((q) => {
          const mine = attempts.filter((a) => a.quiz_id === q.id);
          const latest = mine[0] ?? null;
          const graded = latest?.status === 'graded';
          const total = latest ? (Number(latest.auto_score) || 0) + (graded ? Number(latest.manual_score) || 0 : 0) : null;
          return { ...q, attempts: mine.length, latest, total, graded };
        });
        if (alive) setItems(rows);
      } catch (err) {
        if (alive) setError(err.message);
      }
    })();
    return () => { alive = false; };
  }, [session]);

  if (error) return <p className="notice">{error}</p>;
  if (!items) return <p className="muted">Loading tests…</p>;

  return (
    <section className="section-stack">
      <h2 className="page-title">Tests and results</h2>
      {items.length === 0 && <p className="muted">No published tests yet. Tests from your courses appear here.</p>}
      <div className="ad-row ad-row-3">
        {items.map((q) => {
          const showScore = q.latest && (q.results_published || q.graded);
          const passed = showScore && q.total >= (q.pass_marks || 0);
          return (
            <div key={q.id} className="card2">
              <FileQuestion size={24} />
              <div className="cert-title">{q.title}</div>
              <div className="muted small">{q.courses?.title || 'Course'} · {q.duration_minutes || 0} min</div>
              <div className="small" style={{ marginTop: 8 }}>
                {!q.latest && 'Not attempted yet'}
                {q.latest && !showScore && 'Submitted. Result not published yet.'}
                {showScore && (
                  <>
                    Score <strong>{q.total}</strong>
                    {q.pass_marks ? <> · pass mark {q.pass_marks} · {passed ? 'Passed' : 'Not passed'}</> : null}
                  </>
                )}
              </div>
              <div className="muted small">Attempts: {q.attempts}</div>
              <div className="row-actions">
                <Link className="btn btn-primary btn-sm" to={`/tests/${q.id}`}>{q.latest ? 'Take again' : 'Start test'}</Link>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
