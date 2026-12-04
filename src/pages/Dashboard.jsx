import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function Dashboard() {
  const { profile, session } = useAuth();
  const userId = session.user.id;
  const [attempts, setAttempts] = useState([]);
  const [subs, setSubs] = useState([]);
  const [enrolled, setEnrolled] = useState(0);
  const [certs, setCerts] = useState([]);

  useEffect(() => {
    supabase.from('certificates').select('serial, issued_at, courses(title)')
      .eq('student_id', userId).order('issued_at', { ascending: false })
      .then(({ data }) => setCerts(data ?? []));
    supabase.from('quiz_attempts').select('id, auto_score, manual_score, status, submitted_at, quizzes(title, pass_marks)')
      .eq('student_id', userId).order('submitted_at', { ascending: false })
      .then(({ data }) => setAttempts(data ?? []));
    supabase.from('submissions').select('marks, feedback, submitted_at, assignments(title, max_marks)')
      .eq('student_id', userId).order('submitted_at', { ascending: false })
      .then(({ data }) => setSubs(data ?? []));
    supabase.from('course_enrollments').select('course_id', { count: 'exact', head: true })
      .eq('student_id', userId)
      .then(({ count }) => setEnrolled(count ?? 0));
  }, [userId]);

  const totalScore = (a) => (a.status === 'graded' ? (Number(a.auto_score) || 0) + (Number(a.manual_score) || 0) : null);

  return (
    <section className="container section">
      <div className="section-head">
        <span className="pill">{profile?.role?.replace('_', ' ') ?? 'student'}</span>
        <h2>Welcome, {profile?.full_name || session.user.email}</h2>
        <p>You are enrolled in {enrolled} {enrolled === 1 ? 'course' : 'courses'}.</p>
      </div>

      <div className="grid-2">
        <div className="card form-card">
          <h3>Quiz results</h3>
          <ul className="list">
            {attempts.map((a) => {
              const total = totalScore(a);
              return (
                <li key={a.id}>
                  {a.quizzes?.title}: {total === null
                    ? <span className="pill warn">Waiting for grading</span>
                    : <strong>{total}</strong>}
                  {total !== null && a.quizzes?.pass_marks != null && (
                    <span className="muted small"> · {total >= a.quizzes.pass_marks ? 'Passed' : 'Not passed'}</span>
                  )}
                </li>
              );
            })}
            {!attempts.length && <li>No quiz attempts yet. <Link to="/student/courses">Browse courses</Link></li>}
          </ul>
        </div>

        <div className="card form-card">
          <h3>Assignment marks</h3>
          <ul className="list">
            {subs.map((s, i) => (
              <li key={i}>
                {s.assignments?.title}: {s.marks == null
                  ? <span className="pill warn">Not graded yet</span>
                  : <strong>{s.marks}/{s.assignments?.max_marks}</strong>}
                {s.feedback && <div className="muted small">Feedback: {s.feedback}</div>}
              </li>
            ))}
            {!subs.length && <li>No submissions yet.</li>}
          </ul>
        </div>
      </div>

      <div className="card form-card" style={{ marginTop: 16 }}>
        <h3>My certificates</h3>
        <ul className="list">
          {certs.map((c) => (
            <li key={c.serial}>
              {c.courses?.title || 'Course'} · <code>{c.serial}</code>
              <div className="muted small">
                Issued {new Date(c.issued_at).toLocaleDateString()} · <a href={`/certificate/${c.serial}`} target="_blank" rel="noreferrer">Print</a> · <a href={`/verify/${c.serial}`} target="_blank" rel="noreferrer">Verify</a>
              </div>
            </li>
          ))}
          {!certs.length && <li>No certificates yet. They are issued after you complete a course.</li>}
        </ul>
      </div>
    </section>
  );
}
