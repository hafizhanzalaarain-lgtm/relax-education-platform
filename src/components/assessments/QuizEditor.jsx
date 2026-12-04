import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';

const TYPES = [
  { value: 'mcq', label: 'Multiple choice (one answer)' },
  { value: 'multi', label: 'Multiple answers' },
  { value: 'true_false', label: 'True or false' },
  { value: 'yes_no', label: 'Yes or no' },
  { value: 'fill', label: 'Fill in the blank' },
  { value: 'matching', label: 'Matching' },
  { value: 'short', label: 'Short answer (manual)' },
  { value: 'essay', label: 'Essay (manual)' },
  { value: 'audio', label: 'Audio response (manual)' },
];

const MANUAL = ['short', 'essay', 'audio'];
const blankQuiz = { title: '', duration_minutes: 30, pass_marks: 0, negative_marks: 0, attempt_limit: 1, randomize: false, results_published: true };
const blankQ = { type: 'mcq', prompt: '', options: '', answer: '', marks: 1, media_url: '', media_type: 'audio' };

// Split "a | b | c" into a clean list.
const parts = (s) => s.split('|').map((x) => x.trim()).filter(Boolean);

// Create quizzes and questions. Answer keys are read through get_quiz_answer_keys (students cannot read them).
export default function QuizEditor({ courseId }) {
  const [quizzes, setQuizzes] = useState([]);
  const [quizId, setQuizId] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [keys, setKeys] = useState({});
  const [quizForm, setQuizForm] = useState(blankQuiz);
  const [qForm, setQForm] = useState(blankQ);
  const [banks, setBanks] = useState([]);
  const [bankName, setBankName] = useState('');
  const [bankId, setBankId] = useState('');
  const [saveBank, setSaveBank] = useState({});
  const [notice, setNotice] = useState('');

  async function loadQuizzes() {
    const { data, error } = await supabase.from('quizzes').select('*').eq('course_id', courseId).order('created_at');
    if (error) return setNotice(error.message);
    setQuizzes(data ?? []);
  }

  async function loadBanks() {
    const { data } = await supabase.from('question_banks').select('id, name').eq('course_id', courseId).order('name');
    setBanks(data ?? []);
    if (data?.length) setBankId((cur) => cur || data[0].id);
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

  useEffect(() => { setQuizId(null); setQuestions([]); loadQuizzes(); loadBanks(); }, [courseId]);
  useEffect(() => { if (quizId) loadQuestions(quizId); }, [quizId]);

  async function createQuiz(e) {
    e.preventDefault();
    const { data: auth } = await supabase.auth.getUser();
    const { data, error } = await supabase.from('quizzes').insert({
      course_id: courseId,
      title: quizForm.title,
      duration_minutes: Number(quizForm.duration_minutes) || 30,
      pass_marks: Number(quizForm.pass_marks) || 0,
      negative_marks: Number(quizForm.negative_marks) || 0,
      attempt_limit: Math.max(1, Number(quizForm.attempt_limit) || 1),
      randomize: !!quizForm.randomize,
      results_published: !!quizForm.results_published,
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

  async function togglePublishResults(q) {
    const { error } = await supabase.from('quizzes').update({ results_published: !q.results_published }).eq('id', q.id);
    setNotice(error ? error.message : 'Result visibility updated.');
    loadQuizzes();
  }

  async function deleteQuiz(q) {
    if (!window.confirm(`Delete quiz "${q.title}" with all its questions and attempts?`)) return;
    const { error } = await supabase.from('quizzes').delete().eq('id', q.id);
    setNotice(error ? error.message : 'Quiz deleted.');
    if (quizId === q.id) setQuizId(null);
    loadQuizzes();
  }

  // Build the stored options and answer key for each question type.
  function buildQuestion(f) {
    if (f.type === 'mcq') {
      const options = parts(f.options);
      if (options.length < 2 || !options.includes(f.answer.trim())) return { error: 'Multiple choice needs at least 2 options, and the correct answer must be one of them.' };
      return { options, answer: f.answer.trim() };
    }
    if (f.type === 'multi') {
      const options = parts(f.options);
      const correct = parts(f.answer);
      if (options.length < 2 || !correct.length || !correct.every((c) => options.includes(c))) {
        return { error: 'Multiple answers needs 2 or more options, and every correct answer (separated by |) must be one of them.' };
      }
      return { options, answer: JSON.stringify(correct) };
    }
    if (f.type === 'true_false') {
      if (!['True', 'False'].includes(f.answer)) return { error: 'Choose the correct answer.' };
      return { options: ['True', 'False'], answer: f.answer };
    }
    if (f.type === 'yes_no') {
      if (!['Yes', 'No'].includes(f.answer)) return { error: 'Choose the correct answer.' };
      return { options: ['Yes', 'No'], answer: f.answer };
    }
    if (f.type === 'fill') {
      if (!f.answer.trim()) return { error: 'Enter the correct word. Separate other accepted spellings with |.' };
      return { options: null, answer: f.answer.trim() };
    }
    if (f.type === 'matching') {
      // Enter pairs as "Left = Right", separated by |
      const pairs = parts(f.options).map((p) => p.split('=').map((x) => x.trim()));
      if (pairs.length < 2 || pairs.some((p) => p.length !== 2 || !p[0] || !p[1])) {
        return { error: 'Matching needs at least 2 pairs written as "Left = Right", separated by |.' };
      }
      const map = Object.fromEntries(pairs);
      const right = shuffleOnce(pairs.map((p) => p[1]));
      return { options: { left: pairs.map((p) => p[0]), right }, answer: JSON.stringify(map) };
    }
    // short, essay, audio: graded by hand
    return { options: null, answer: null };
  }

  async function addQuestion(e) {
    e.preventDefault();
    const built = buildQuestion(qForm);
    if (built.error) return setNotice(built.error);

    const { error } = await supabase.from('quiz_questions').insert({
      quiz_id: quizId,
      position: questions.length + 1,
      type: qForm.type,
      prompt: qForm.prompt,
      options: built.options,
      answer: built.answer,
      marks: Number(qForm.marks) || 1,
      grading_mode: MANUAL.includes(qForm.type) ? 'manual' : 'auto',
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

  async function createBank(e) {
    e.preventDefault();
    const { data: auth } = await supabase.auth.getUser();
    const { data, error } = await supabase.from('question_banks').insert({ course_id: courseId, name: bankName.trim(), created_by: auth.user.id })
      .select('id').single();
    if (error) return setNotice(error.message);
    setBankName('');
    setBankId(data.id);
    setNotice('Question bank created.');
    loadBanks();
  }

  async function addToBank(q) {
    const target = saveBank[q.id] || bankId;
    if (!target) return setNotice('Create a question bank first.');
    const { error } = await supabase.from('bank_questions').insert({
      bank_id: target,
      type: q.type,
      prompt: q.prompt,
      options: q.options,
      answer: keys[q.id] ?? null,
      marks: q.marks,
      grading_mode: q.grading_mode,
    });
    setNotice(error ? error.message : 'Saved to the question bank.');
  }

  async function importBank() {
    if (!bankId || !quizId) return setNotice('Open a quiz and choose a bank.');
    const { data, error } = await supabase.rpc('import_bank_questions', { p_quiz_id: quizId, p_bank_id: bankId });
    setNotice(error ? error.message : `${data} question(s) added from the bank.`);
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
          <label>Negative marks per wrong answer<input type="number" min="0" step="0.25" value={quizForm.negative_marks} onChange={(e) => setQuizForm({ ...quizForm, negative_marks: e.target.value })} /></label>
          <label>Attempts allowed<input type="number" min="1" value={quizForm.attempt_limit} onChange={(e) => setQuizForm({ ...quizForm, attempt_limit: e.target.value })} /></label>
          <label className="option"><input type="checkbox" checked={quizForm.randomize} onChange={(e) => setQuizForm({ ...quizForm, randomize: e.target.checked })} /> Randomize question order</label>
          <label className="option"><input type="checkbox" checked={quizForm.results_published} onChange={(e) => setQuizForm({ ...quizForm, results_published: e.target.checked })} /> Show results to students</label>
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
                  <button className="btn btn-ghost btn-sm" onClick={() => togglePublishResults(q)}>{q.results_published ? 'Hide results' : 'Show results'}</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => deleteQuiz(q)}>Delete</button>
                </span>
              </li>
            ))}
            {!quizzes.length && <li>No quizzes yet.</li>}
          </ul>
        </div>
      </div>

      <div className="card form-card">
        <h3>Question banks</h3>
        <div className="row-item" style={{ flexWrap: 'wrap', gap: 8 }}>
          <form onSubmit={createBank} style={{ display: 'flex', gap: 8 }}>
            <input placeholder="New bank name" value={bankName} onChange={(e) => setBankName(e.target.value)} required />
            <button className="btn btn-ghost btn-sm">Create bank</button>
          </form>
          <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select value={bankId} onChange={(e) => setBankId(e.target.value)}>
              {banks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <button className="btn btn-ghost btn-sm" onClick={importBank} disabled={!selected}>Import bank into open quiz</button>
          </span>
        </div>
      </div>

      {selected && (
        <div className="grid-2">
          <div className="card form-card">
            <h3>Questions: {selected.title}</h3>
            <ol className="list">
              {questions.map((q) => (
                <li key={q.id} className="row-item" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <span>
                    {q.prompt} <span className="muted small">· {q.type.replace('_', ' ')} · {q.marks} marks · answer: {keys[q.id] ?? '—'}</span>
                  </span>
                  <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <select value={saveBank[q.id] || bankId} onChange={(e) => setSaveBank({ ...saveBank, [q.id]: e.target.value })}>
                      {banks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                    <button className="btn btn-ghost btn-sm" onClick={() => addToBank(q)}>Save to bank</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => deleteQuestion(q.id)}>Remove</button>
                  </span>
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

            {(qForm.type === 'mcq' || qForm.type === 'multi') && (
              <>
                <label>Options (separate with |)<input placeholder="Option A | Option B | Option C" value={qForm.options} onChange={(e) => setQForm({ ...qForm, options: e.target.value })} /></label>
                <label>{qForm.type === 'multi' ? 'Correct answers (separate with |, each must match an option)' : 'Correct answer (must match an option exactly)'}
                  <input value={qForm.answer} onChange={(e) => setQForm({ ...qForm, answer: e.target.value })} />
                </label>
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
            {qForm.type === 'fill' && (
              <label>Correct word (other accepted spellings after |)<input value={qForm.answer} onChange={(e) => setQForm({ ...qForm, answer: e.target.value })} /></label>
            )}
            {qForm.type === 'matching' && (
              <label>Pairs (Left = Right, separated by |)
                <input placeholder="Cat = Meow | Dog = Woof | Cow = Moo" value={qForm.options} onChange={(e) => setQForm({ ...qForm, options: e.target.value })} />
              </label>
            )}
            {MANUAL.includes(qForm.type) && <p className="muted small">These answers are graded by hand in the Grading tab.</p>}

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

// Right-hand items of a matching question are shown in a shuffled order once, when the question is saved.
function shuffleOnce(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
