import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';
import { uploadFile } from '../lib/storage.js';

// Shuffle a copy of an array (used for randomized quizzes).
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Student quiz screen. Scores are calculated on the server by submit_quiz_attempt.
export default function TestTake() {
  const { testId } = useParams();
  const navigate = useNavigate();
  const { session } = useAuth();
  const [quiz, setQuiz] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const answersRef = useRef({});
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [submitted, setSubmitted] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.from('quizzes').select('id, title, duration_minutes, pass_marks, randomize, results_published').eq('id', testId).single()
      .then(({ data, error }) => {
        if (error) return setError('This quiz is not available.');
        setQuiz(data);
        setSecondsLeft(data.duration_minutes * 60);
      });
    supabase.from('quiz_questions')
      .select('id, position, type, prompt, options, marks, media_url, media_type')
      .eq('quiz_id', testId).order('position')
      .then(({ data }) => setQuestions(data ?? []));
  }, [testId]);

  // Randomized quizzes show questions (and multiple-choice options) in a new order for each student.
  const ordered = useMemo(() => {
    if (!quiz?.randomize) return questions;
    return shuffle(questions).map((q) => (q.type === 'mcq' ? { ...q, options: shuffle(q.options || []) } : q));
  }, [quiz, questions]);

  function setAnswer(id, value) {
    answersRef.current = { ...answersRef.current, [id]: value };
    setAnswers(answersRef.current);
  }

  async function uploadAudio(q, file) {
    if (!file) return;
    setBusy(true);
    try {
      // Students write only inside their own folder: <student_id>/quiz-<quiz>/<question>/...
      const path = await uploadFile('submissions', `${session.user.id}/quiz-${testId}/${q.id}`, file);
      setAnswer(q.id, path);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (busy || submitted) return;
    setBusy(true);
    setError('');
    const { data: attemptId, error } = await supabase.rpc('submit_quiz_attempt', {
      p_quiz_id: testId,
      p_answers: answersRef.current,
    });
    if (error) {
      setBusy(false);
      return setError(error.message);
    }
    const { data: attempt } = await supabase.from('quiz_attempts')
      .select('auto_score, status').eq('id', attemptId).single();
    setSubmitted(attempt ?? { status: 'submitted' });
    setBusy(false);
  }

  // Countdown; auto-submit when time is up
  useEffect(() => {
    if (!quiz || submitted || secondsLeft === null) return;
    if (secondsLeft <= 0) { submit(); return; }
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [secondsLeft, quiz, submitted]);

  if (error && !quiz) return <p className="container section notice">{error}</p>;
  if (!quiz) return <p className="container section">Loading...</p>;

  if (submitted) {
    const graded = submitted.status === 'graded';
    return (
      <section className="container narrow section">
        <div className="card form-card">
          <span className="pill ok">Submitted</span>
          <h2>{quiz.title}</h2>
          {graded && quiz.results_published
            ? <p>Your score: <strong>{submitted.auto_score}</strong>. {submitted.auto_score >= quiz.pass_marks ? 'You passed.' : 'Keep practising.'}</p>
            : <p>Your answers were saved. Some answers need teacher grading, or results are published later. You will see the result on your dashboard.</p>}
          <div className="form-actions">
            <button className="btn btn-primary" onClick={() => navigate('/dashboard')}>Go to dashboard</button>
          </div>
        </div>
      </section>
    );
  }

  const mins = Math.floor(Math.max(secondsLeft, 0) / 60);
  const secs = String(Math.max(secondsLeft, 0) % 60).padStart(2, '0');

  return (
    <section className="container narrow section">
      <div className="card form-card">
        <div className="row-item">
          <h2>{quiz.title}</h2>
          <span className="pill live">Time left {mins}:{secs}</span>
        </div>
        <p className="muted">Answer every question. You can submit only once.</p>
      </div>

      {ordered.map((q, i) => (
        <div className="card form-card" key={q.id}>
          <p><strong>Q{i + 1}.</strong> {q.prompt} <span className="muted small">({q.marks} {q.marks === 1 ? 'mark' : 'marks'})</span></p>
          {q.media_url && (q.media_type === 'video'
            ? <video controls src={q.media_url} className="media" />
            : <audio controls src={q.media_url} className="media" />)}

          {(q.type === 'mcq' || q.type === 'true_false' || q.type === 'yes_no') && (q.options || []).map((opt) => (
            <label key={opt} className="option">
              <input type="radio" name={q.id} value={opt} checked={answers[q.id] === opt}
                onChange={() => setAnswer(q.id, opt)} />
              {opt}
            </label>
          ))}

          {q.type === 'multi' && (q.options || []).map((opt) => {
            const picked = answers[q.id] || [];
            return (
              <label key={opt} className="option">
                <input type="checkbox" checked={picked.includes(opt)}
                  onChange={(e) => setAnswer(q.id, e.target.checked ? [...picked, opt] : picked.filter((x) => x !== opt))} />
                {opt}
              </label>
            );
          })}

          {q.type === 'fill' && (
            <input placeholder="Type the missing word" value={answers[q.id] ?? ''} onChange={(e) => setAnswer(q.id, e.target.value)} />
          )}

          {q.type === 'matching' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(q.options?.left || []).map((left) => (
                <label key={left} className="option" style={{ justifyContent: 'space-between' }}>
                  <span>{left}</span>
                  <select value={(answers[q.id] || {})[left] ?? ''}
                    onChange={(e) => setAnswer(q.id, { ...(answers[q.id] || {}), [left]: e.target.value })}>
                    <option value="">Choose</option>
                    {(q.options?.right || []).map((right) => <option key={right} value={right}>{right}</option>)}
                  </select>
                </label>
              ))}
            </div>
          )}

          {(q.type === 'short' || q.type === 'essay') && (
            <textarea rows={q.type === 'essay' ? 8 : 4} placeholder={q.type === 'essay' ? 'Write your essay' : 'Type your answer'}
              value={answers[q.id] ?? ''} onChange={(e) => setAnswer(q.id, e.target.value)} />
          )}

          {q.type === 'audio' && (
            <div>
              <input type="file" accept="audio/*,video/webm,video/mp4" onChange={(e) => uploadAudio(q, e.target.files[0])} />
              {answers[q.id] && <p className="muted small">Answer uploaded.</p>}
              <p className="muted small">Record on your phone or computer, then upload the file here. Up to 20 MB.</p>
            </div>
          )}
        </div>
      ))}

      {error && <p className="notice">{error}</p>}
      <div className="form-actions">
        <button className="btn btn-primary" onClick={submit} disabled={busy}>{busy ? 'Submitting...' : 'Submit quiz'}</button>
      </div>
    </section>
  );
}
