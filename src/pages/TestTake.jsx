import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';

// question types: mcq, true_false, yes_no, short
export default function TestTake() {
  const { testId } = useParams();
  const { session } = useAuth();
  const navigate = useNavigate();
  const [test, setTest] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);

  useEffect(() => {
    supabase.from('tests').select('*').eq('id', testId).single().then(({ data }) => setTest(data));
    supabase.from('questions').select('*').eq('test_id', testId).order('position')
      .then(({ data }) => setQuestions(data ?? []));
  }, [testId]);

  async function submit() {
    // Objective questions are auto-marked. Short answers are kept for teacher review.
    let score = 0;
    questions.forEach((q) => {
      if (q.type !== 'short' && (answers[q.id] || '').toLowerCase() === (q.answer || '').toLowerCase()) {
        score += q.marks;
      }
    });
    const { error } = await supabase.from('attempts').insert({
      test_id: testId,
      student_id: session.user.id,
      answers,
      score,
      submitted_at: new Date().toISOString(),
    });
    if (error) return alert(error.message);
    setResult(score);
  }

  if (!test) return <p className="container section">Loading...</p>;

  if (result !== null) {
    return (
      <section className="container narrow section card">
        <h2>Test submitted</h2>
        <p>Your objective score: {result}</p>
        <button className="btn btn-primary" onClick={() => navigate('/dashboard')}>Go to dashboard</button>
      </section>
    );
  }

  return (
    <section className="container narrow section">
      <h2>{test.title}</h2>
      <p>Time limit: {test.duration_minutes} minutes</p>
      {questions.map((q, i) => (
        <div className="card question" key={q.id}>
          <p><strong>Q{i + 1}.</strong> {q.prompt} <small>({q.marks} marks)</small></p>
          {q.media_url && (q.media_type === 'video'
            ? <video controls src={q.media_url} className="media" />
            : <audio controls src={q.media_url} className="media" />)}
          {q.type === 'mcq' && (q.options || []).map((opt) => (
            <label key={opt} className="option">
              <input type="radio" name={q.id} value={opt} onChange={() => setAnswers({ ...answers, [q.id]: opt })} /> {opt}
            </label>
          ))}
          {(q.type === 'true_false' || q.type === 'yes_no') && ['True', 'False'].map((v) => (
            <label key={v} className="option">
              <input type="radio" name={q.id} value={q.type === 'yes_no' ? (v === 'True' ? 'Yes' : 'No') : v}
                onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} />
              {q.type === 'yes_no' ? (v === 'True' ? 'Yes' : 'No') : v}
            </label>
          ))}
          {q.type === 'short' && (
            <textarea rows={3} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} />
          )}
        </div>
      ))}
      <button className="btn btn-primary" onClick={submit}>Submit test</button>
    </section>
  );
}
