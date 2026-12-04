import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { openFile } from '../../lib/storage.js';

// Teacher assignments: create for own batches, see who submitted, open files, and grade with feedback.
export default function TeacherAssignments() {
  const { session } = useAuth();
  const me = session?.user?.id;
  const [batches, setBatches] = useState([]);
  const [items, setItems] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [subs, setSubs] = useState([]);
  const [form, setForm] = useState({ batch_id: '', title: '', instructions: '', due_at: '', max_marks: 10 });
  const [notice, setNotice] = useState('');

  async function load() {
    if (!me) return;
    const [b, a] = await Promise.all([
      supabase.from('batches').select('id, name, course_id, courses(title)').eq('teacher_id', me).order('name'),
      supabase.from('assignments').select('id, title, due_at, max_marks, batch_id, batches(name)').not('batch_id', 'is', null).order('due_at', { ascending: false }),
    ]);
    if (b.error || a.error) return setNotice((b.error || a.error).message);
    setBatches(b.data ?? []);
    setItems(a.data ?? []);
    setForm((f) => ({ ...f, batch_id: f.batch_id || b.data?.[0]?.id || '' }));
  }

  useEffect(() => { load(); }, [me]);

  async function create(e) {
    e.preventDefault();
    const batch = batches.find((b) => b.id === form.batch_id);
    if (!batch) return setNotice('Choose one of your batches.');
    const { error } = await supabase.from('assignments').insert({
      course_id: batch.course_id,
      batch_id: batch.id,
      title: form.title.trim(),
      instructions: form.instructions.trim(),
      due_at: form.due_at ? new Date(form.due_at).toISOString() : null,
      max_marks: Number(form.max_marks) || 10,
      created_by: me,
    });
    setNotice(error ? error.message : 'Assignment created for the batch.');
    if (!error) setForm({ ...form, title: '', instructions: '', due_at: '' });
    load();
  }

  async function remove(a) {
    if (!window.confirm(`Delete "${a.title}" and all its submissions?`)) return;
    const { error } = await supabase.from('assignments').delete().eq('id', a.id);
    setNotice(error ? error.message : 'Deleted.');
    load();
  }

  async function showSubmissions(a) {
    if (openId === a.id) return setOpenId(null);
    setOpenId(a.id);
    const { data, error } = await supabase.from('submissions')
      .select('id, student_id, text_answer, file_url, submitted_at, marks, feedback, profiles(full_name)')
      .eq('assignment_id', a.id).order('submitted_at', { ascending: false });
    if (error) return setNotice(error.message);
    setSubs(data ?? []);
  }

  async function grade(s, marks, feedback) {
    const n = Number(marks);
    const max = items.find((a) => a.id === openId)?.max_marks ?? 10;
    if (Number.isNaN(n) || n < 0 || n > max) return setNotice(`Marks must be between 0 and ${max}.`);
    const { error } = await supabase.from('submissions').update({
      marks: n, feedback: feedback.trim(), graded_by: me, graded_at: new Date().toISOString(),
    }).eq('id', s.id);
    setNotice(error ? error.message : 'Graded. The student can see it now.');
    if (!error) showSubmissions({ id: openId });
  }

  async function openSubmissionFile(s) {
    try { await openFile('submissions', s.file_url); } catch (err) { setNotice(err.message); }
  }

  return (
    <section className="section-stack">
      <h2 className="page-title">Assignments</h2>
      <form className="card2 form" onSubmit={create}>
        <h3>New assignment for a batch</h3>
        <label>Batch
          <select value={form.batch_id} onChange={(e) => setForm({ ...form, batch_id: e.target.value })} required>
            {!batches.length && <option value="">No batches assigned to you yet</option>}
            {batches.map((b) => <option key={b.id} value={b.id}>{b.courses?.title} · {b.name}</option>)}
          </select>
        </label>
        <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required minLength={3} /></label>
        <label>Instructions<textarea rows={4} value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} /></label>
        <div className="form-row">
          <label>Due date<input type="datetime-local" value={form.due_at} onChange={(e) => setForm({ ...form, due_at: e.target.value })} /></label>
          <label>Max marks<input type="number" min="1" max="1000" value={form.max_marks} onChange={(e) => setForm({ ...form, max_marks: e.target.value })} /></label>
        </div>
        <div className="form-actions"><button className="btn btn-primary" disabled={!batches.length}>Create assignment</button></div>
      </form>

      <div className="card2">
        <h3>Your assignments</h3>
        <ul className="list">
          {items.map((a) => (
            <li key={a.id} className="batch-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div className="row-actions" style={{ justifyContent: 'space-between' }}>
                <span><strong>{a.title}</strong> <span className="muted small">· {a.batches?.name} · {a.due_at ? `due ${new Date(a.due_at).toLocaleString()}` : 'no due date'} · out of {a.max_marks}</span></span>
                <span className="row-actions">
                  <button className="btn btn-ghost btn-sm" onClick={() => showSubmissions(a)}>{openId === a.id ? 'Hide submissions' : 'Submissions'}</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => remove(a)}>Delete</button>
                </span>
              </div>
              {openId === a.id && (
                <div style={{ marginTop: 10 }}>
                  {subs.length === 0 && <p className="muted small">No submissions yet.</p>}
                  {subs.map((s) => <GradeRow key={s.id} s={s} max={a.max_marks} onGrade={grade} onOpenFile={openSubmissionFile} />)}
                </div>
              )}
            </li>
          ))}
          {!items.length && <li className="muted">No assignments yet.</li>}
        </ul>
      </div>
      {notice && <p className="notice">{notice}</p>}
    </section>
  );
}

function GradeRow({ s, max, onGrade, onOpenFile }) {
  const [marks, setMarks] = useState(s.marks ?? '');
  const [feedback, setFeedback] = useState(s.feedback ?? '');
  return (
    <div className="card2" style={{ marginBottom: 10 }}>
      <div><strong>{s.profiles?.full_name || 'Student'}</strong> <span className="muted small">· submitted {new Date(s.submitted_at).toLocaleString()}</span></div>
      {s.text_answer && <p style={{ whiteSpace: 'pre-wrap' }}>{s.text_answer}</p>}
      {s.file_url && <button className="btn btn-ghost btn-sm" onClick={() => onOpenFile(s)}>Open file</button>}
      <div className="form-row" style={{ marginTop: 8 }}>
        <label>Marks (out of {max})<input type="number" min="0" max={max} value={marks} onChange={(e) => setMarks(e.target.value)} /></label>
        <label>Feedback<input value={feedback} onChange={(e) => setFeedback(e.target.value)} maxLength={1000} /></label>
      </div>
      <div className="form-actions"><button className="btn btn-primary btn-sm" onClick={() => onGrade(s, marks, feedback)} disabled={marks === ''}>Save grade</button></div>
    </div>
  );
}
