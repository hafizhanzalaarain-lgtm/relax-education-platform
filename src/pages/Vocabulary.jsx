import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';

const STAFF = ['super_admin', 'admin', 'teacher'];

// Vocabulary: a word list per course, progress tracking, and a daily challenge.
export default function Vocabulary() {
  const { session, profile } = useAuth();
  const me = session?.user?.id;
  const isStaff = STAFF.includes(profile?.role);
  const [words, setWords] = useState([]);
  const [learned, setLearned] = useState(new Set());
  const [courses, setCourses] = useState([]);
  const [form, setForm] = useState({ word: '', meaning: '', example: '', course_id: '' });
  const [answers, setAnswers] = useState({});
  const [notice, setNotice] = useState('');

  async function load() {
    const [w, p, c] = await Promise.all([
      supabase.from('vocabulary_words').select('id, word, meaning, example, course_id').order('word'),
      me ? supabase.from('vocabulary_progress').select('word_id').eq('student_id', me) : Promise.resolve({ data: [] }),
      supabase.from('courses').select('id, title').order('title'),
    ]);
    if (w.error) return setNotice(w.error.message);
    setWords(w.data ?? []);
    setLearned(new Set((p.data ?? []).map((x) => x.word_id)));
    setCourses(c.data ?? []);
  }

  useEffect(() => { load(); }, [me]);

  // Daily challenge: one unlearned word per day, with four meaning choices.
  const challenge = useMemo(() => {
    const pool = words.filter((w) => !learned.has(w.id));
    if (!pool.length || words.length < 4) return null;
    const day = Math.floor(Date.now() / 86400000);
    const target = pool[day % pool.length];
    const distractors = words.filter((w) => w.id !== target.id).slice(0, 3).map((w) => w.meaning);
    const options = [target.meaning, ...distractors].sort((a, b) => (a.length - b.length) || a.localeCompare(b));
    return { target, options };
  }, [words, learned]);

  async function markLearned(id) {
    const { error } = await supabase.from('vocabulary_progress').upsert({ student_id: me, word_id: id, learned_at: new Date().toISOString() });
    setNotice(error ? error.message : 'Marked as learned.');
    load();
  }

  async function addWord(e) {
    e.preventDefault();
    const { error } = await supabase.from('vocabulary_words').insert({
      word: form.word.trim(),
      meaning: form.meaning.trim(),
      example: form.example.trim() || null,
      course_id: form.course_id || null,
      created_by: me,
    });
    setNotice(error ? error.message : 'Word added.');
    if (!error) setForm({ word: '', meaning: '', example: '', course_id: '' });
    load();
  }

  async function removeWord(id) {
    const { error } = await supabase.from('vocabulary_words').delete().eq('id', id);
    setNotice(error ? error.message : 'Word deleted.');
    load();
  }

  const answered = challenge && answers[challenge.target.id];

  return (
    <section className="container section">
      <div className="section-head">
        <span className="pill">English vocabulary</span>
        <h2>Vocabulary and daily challenge</h2>
        <p>{learned.size} of {words.length} words learned.</p>
      </div>

      {challenge && (
        <div className="card form-card">
          <h3>Today's challenge</h3>
          <p>What does <strong>{challenge.target.word}</strong> mean?</p>
          <div className="form-grid">
            {challenge.options.map((opt) => {
              const correct = opt === challenge.target.meaning;
              const picked = answers[challenge.target.id] === opt;
              return (
                <button key={opt} className={`btn ${picked ? (correct ? 'btn-primary' : 'btn-ghost') : 'btn-ghost'}`}
                  disabled={!!answered} onClick={() => setAnswers({ ...answers, [challenge.target.id]: opt })}>
                  {opt}
                </button>
              );
            })}
          </div>
          {answered && (
            <p className="notice">
              {answered === challenge.target.meaning ? 'Correct!' : `Not quite. It means: ${challenge.target.meaning}.`}
              {' '}
              <button className="btn btn-ghost btn-sm" onClick={() => markLearned(challenge.target.id)}>Mark as learned</button>
            </p>
          )}
        </div>
      )}

      <div className="card form-card">
        <h3>Word list</h3>
        <table className="table">
          <thead><tr><th>Word</th><th>Meaning</th><th>Example</th><th></th></tr></thead>
          <tbody>
            {words.map((w) => (
              <tr key={w.id}>
                <td><strong>{w.word}</strong></td>
                <td>{w.meaning}</td>
                <td className="muted small">{w.example || '—'}</td>
                <td style={{ display: 'flex', gap: 6 }}>
                  {learned.has(w.id)
                    ? <span className="pill ok">Learned</span>
                    : <button className="btn btn-ghost btn-sm" onClick={() => markLearned(w.id)}>Mark learned</button>}
                  {isStaff && <button className="btn btn-ghost btn-sm" onClick={() => removeWord(w.id)}>Delete</button>}
                </td>
              </tr>
            ))}
            {!words.length && <tr><td colSpan={4}>No words yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {isStaff && (
        <form className="card form-card form" onSubmit={addWord} style={{ marginTop: 16 }}>
          <h3>Add a word</h3>
          <div className="form-grid">
            <label>Word<input value={form.word} onChange={(e) => setForm({ ...form, word: e.target.value })} required /></label>
            <label>Meaning<input value={form.meaning} onChange={(e) => setForm({ ...form, meaning: e.target.value })} required /></label>
            <label>Example sentence<input value={form.example} onChange={(e) => setForm({ ...form, example: e.target.value })} /></label>
            <label>Course
              <select value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })}>
                <option value="">All students</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </label>
          </div>
          <div className="form-actions"><button className="btn btn-primary">Add word</button></div>
        </form>
      )}

      {notice && <p className="notice">{notice}</p>}
    </section>
  );
}
