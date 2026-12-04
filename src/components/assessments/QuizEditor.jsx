import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';

const TYPES = [
  { value: 'mcq', label: 'Multiple choice' },
  { value: 'true_false', label: 'True or false' },
  { value: 'yes_no', label: 'Yes or no' },
  { value: 'short', label: 'Short answer (manual)' },
];

const blankQuiz = { title: '', duration_minutes: 30, pass_marks: 0 };
const blankQ = { type: 'mcq', prompt: '', options: '', answer: '', marks: 1, media_url: '', media_type: 'audio' };

// Create quizzes and questions. Answer keys are read through get_quiz_answer_keys (students cannot read them).
export default function QuizEditor({ courseId }) {
  const [quizzes, setQuizzes] = useState([]);
  const [quizId, setQuizId] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [keys, setKeys] = useState({});
  const [quizForm, setQuizForm] = useState(blankQuiz);
  const [qForm, setQForm] = useState(blankQ);
  const [notice, setNotice] = useState('');

  async function loadQuizzes() {
    const { data, error } = await supabase.from('quizzes').select('*').eq('course_id', courseId).order('created_at');
    if (error) return setNotice(error.message);
    setQuizzes(data ?? []);
  }

  async function loadQuestions(id) {
    const [q, k] = await Promise.all([
      supabase.from('quiz_questions').select('id, position, type, prompt, options, marks, grading_mode, media_url, media_type')
        .eq('quiz_id', id).order('position'),
      supabase.rpc('get_quiz_answer_keys', { p_quiz_id: id }),
    ]);
    if (q.error) setNotice(q.error.message);
    if (k.error) setNotice(k.error.message);
    setQuestions(q.data ?? []);
    setKeys(Object.fromEntries((k.data ?? []).map((r) => [r.question_id, r.answer])));
  }

  useEffect(() => { setQuizId(null); setQuestions([]); loadQuizzes(); }, [courseId]);
  useEffect(() => { if (quizId) loadQuestions(quizId); }, [quizId]);

  async function createQuiz(e) {
    e.preventDefault();
    const { data: auth } = await supabase.auth.getUser();
    const { data, error } = await supabase.from('quizzes').insert({
      course_id: courseId,
      title: quizForm.title,
      duration_minutes: Number(quizForm.duration_minutes) || 30,
      pass_marks: Number(quizForm.pass_marks) || 0,
      is_published: false,
      created_by: auth.user.id,
    }).select('id').single();
    if (error) return setNotice(error.message);
    setQuizForm(blankQuiz);
    setNotice('Quiz created. Add questions, then publish it.');
    await loadQuizzes();
    setQuizId(data.id);
  }

  async function togglePublish(q) {
    const { error } = await supabase.from('quizzes').update({ is_published: !q.is_published }).eq('id', q.id);
    setNotice(error ? error.message : (q.is_published ? 'Quiz unpublished.' : 'Quiz published.'));
    loadQuizzes();
  }

  async function deleteQuiz(q) {
    if (!window.confirm(`Delete quiz "${q.title}" with all its questions and attempts?`)) return;
    const { error } = await supabase.from('quizzes').delete().eq('id', q.id);
    setNotice(error ? error.message : 'Quiz deleted.');
    if (quizId === q.id) setQuizId(null);
    loadQuizzes();
  }

  async function addQuestion(e) {
    e.preventDefault();
    const options = qForm.type === 'mcq'
      ? qForm.options.split('|').map((s) => s.trim()).filter(Boolean)
      : (qForm.type === 'true_false' ? ['True', 'False'] : (qForm.type === 'yes_no' ? ['Yes', 'No'] : null));

    if (qForm.type === 'mcq' && (options.length < 2 || !options.includes(qForm.answer.trim()))) {
      return setNotice('Multiple choice needs at least 2 options, and the correct answer must be one of them.');
    }
    if ((qForm.type === 'true_false' || qForm.type === 'yes_no') && !options.includes(qForm.answer)) {
      return setNotice('Choose the correct answer.');
    }

    const { error } = await supabase.from('quiz_questions').insert({
      quiz_id: quizId,
      position: questions.length + 1,
      type: qForm.type,
      prompt: qForm.prompt,
      options,
      answer: qForm.type === 'short' ? null : qForm.answer.trim(),
      marks: Number(qForm.marks) || 1,
      grading_mode: qForm.type === 'short' ? 'manual' : 'auto',
      media_url: qForm.media_url || null,
      media_type: qForm.media_url ? qForm.media_type : null,
    });
    if (error) return setNotice(error.message);
    setQForm(blankQ);
    setNotice('Question added.');
    loadQuestions(quizId);
  }

  async function deleteQuestion(id) {
    const { error } = await supabase.from('quiz_questions').delete().eq('id', id);
    setNotice(error ? error.message : 'Question removed.');
    loadQuestions(quizId);
  }

  const selected = quizzes.find((q) => q.id === quizId);

  return (
    <div className="section-stack">
      <div className="grid-2">
        <form className="card form form-card" onSubmit={createQuiz}>
          <h3>New quiz</h3>
          <label>Title<input value={quizForm.title} onChange={(e) => setQuizForm({ ...quizForm, title: e.target.value })} required /></label>
          <label>Time limit (minutes)<input type="number" min="1" value={quizForm.duration_minutes} onChange={(e) => setQuizForm({ ...quizForm, duration_minutes: e.target.value })} /></label>
          <label>Passing marks<input type="number" min="0" value={quizForm.pass_marks} onChange={(e) => setQuizForm({ ...quizForm, pass_marks: e.target.value })} /></label>
          <div className="form-actions"><button className="btn btn-primary">Create quiz</button></div>
        </form>

        <div className="card form-card">
          <h3>Quizzes in this course</h3>
          <ul className="list">
            {quizzes.map((q) => (
              <li key={q.id} className="row-item">
                <button className="link-btn" onClick={() => setQuizId(q.id)}>
                  {q.title} {quizId === q.id && <span className="muted small">(open)</span>}
                </button>
                <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className={`pill ${q.is_published ? 'ok' : ''}`}>{q.is_published ? 'Published' : 'Draft'}</span>
                  <button className="btn btn-ghost btn-sm" onClick={() => togglePublish(q)}>{q.is_published ? 'Unpublish' : 'Publish'}</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => deleteQuiz(q)}>Delete</button>
                </span>
              </li>
            ))}
            {!quizzes.length && <li>No quizzes yet.</li>}
          </ul>
        </div>
      </div>

      {selected && (
        <div className="grid-2">
          <div className="card form-card">
            <h3>Questions: {selected.title}</h3>
            <ol className="list">
              {questions.map((q) => (
                <li key={q.id} className="row-item">
                  <span>
                    {q.prompt} <span className="muted small">· {q.type.replace('_', ' ')} · {q.marks} marks · answer: {keys[q.id] ?? '—'}</span>
                  </span>
                  <button className="btn btn-ghost btn-sm" onClick={() => deleteQuestion(q.id)}>Remove</button>
                </li>
              ))}
              {!questions.length && <li>No questions yet.</li>}
            </ol>
          </div>

          <form className="card form form-card" onSubmit={addQuestion}>
            <h3>Add question</h3>
            <label>Type
              <select value={qForm.type} onChange={(e) => setQForm({ ...qForm, type: e.target.value, answer: '' })}>
                {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </label>
            <label>Question<textarea value={qForm.prompt} onChange={(e) => setQForm({ ...qForm, prompt: e.target.value })} required /></label>

            {qForm.type === 'mcq' && (
              <>
                <label>Options (separate with |)<input placeholder="Option A | Option B | Option C" value={qForm.options} onChange={(e) => setQForm({ ...qForm, options: e.target.value })} /></label>
                <label>Correct answer (must match an option exactly)<input value={qForm.answer} onChange={(e) => setQForm({ ...qForm, answer: e.target.value })} /></label>
              </>
            )}
            {qForm.type === 'true_false' && (
              <label>Correct answer
                <select value={qForm.answer} onChange={(e) => setQForm({ ...qForm, answer: e.target.value })}>
                  <option value="">Select</option><option>True</option><option>False</option>
                </select>
              </label>
            )}
            {qForm.type === 'yes_no' && (
              <label>Correct answer
                <select value={qForm.answer} onChange={(e) => setQForm({ ...qForm, answer: e.target.value })}>
                  <option value="">Select</option><option>Yes</option><option>No</option>
                </select>
              </label>
            )}
            {qForm.type === 'short' && <p className="muted small">Short answers are graded by hand in the Grading tab.</p>}

            <label>Marks<input type="number" min="1" value={qForm.marks} onChange={(e) => setQForm({ ...qForm, marks: e.target.value })} /></label>
            <label>Audio or video link (optional)<input placeholder="https://..." value={qForm.media_url} onChange={(e) => setQForm({ ...qForm, media_url: e.target.value })} /></label>
            <label>Media type
              <select value={qForm.media_type} onChange={(e) => setQForm({ ...qForm, media_type: e.target.value })}>
                <option value="audio">Audio</option><option value="video">Video</option>
              </select>
            </label>
            <div className="form-actions"><button className="btn btn-primary">Add question</button></div>
          </form>
        </div>
      )}

      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}
