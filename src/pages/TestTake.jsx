import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';

// Student quiz screen. Scores are calculated on the server by submit_quiz_attempt.
export default function TestTake() {
  const { testId } = useParams();
  const navigate = useNavigate();
  const [quiz, setQuiz] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const answersRef = useRef({});
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [submitted, setSubmitted] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.from('quizzes').select('id, title, duration_minutes, pass_marks').eq('id', testId).single()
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

  function setAnswer(id, value) {
    answersRef.current = { ...answersRef.current, [id]: value };
    setAnswers(answersRef.current);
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
          {graded
            ? <p>Your score: <strong>{submitted.auto_score}</strong>. {submitted.auto_score >= quiz.pass_marks ? 'You passed.' : 'Keep practising.'}</p>
            : <p>Your answers were saved. Some answers need teacher grading, and you will see the result on your dashboard.</p>}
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

      {questions.map((q, i) => (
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

          {q.type === 'short' && (
            <textarea rows={4} placeholder="Type your answer" value={answers[q.id] ?? ''}
              onChange={(e) => setAnswer(q.id, e.target.value)} />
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
