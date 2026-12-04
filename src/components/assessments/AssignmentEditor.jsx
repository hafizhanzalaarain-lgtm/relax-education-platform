import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';

const blank = { title: '', instructions: '', due_at: '', max_marks: 10 };

// Create and manage assignments for one course. File upload is added with Supabase Storage.
export default function AssignmentEditor({ courseId }) {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(blank);
  const [notice, setNotice] = useState('');

  async function load() {
    const { data, error } = await supabase.from('assignments').select('*').eq('course_id', courseId).order('due_at');
    if (error) return setNotice(error.message);
    setItems(data ?? []);
  }

  useEffect(() => { load(); }, [courseId]);

  async function create(e) {
    e.preventDefault();
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase.from('assignments').insert({
      course_id: courseId,
      title: form.title,
      instructions: form.instructions,
      due_at: form.due_at ? new Date(form.due_at).toISOString() : null,
      max_marks: Number(form.max_marks) || 10,
      created_by: auth.user.id,
    });
    if (error) return setNotice(error.message);
    setForm(blank);
    setNotice('Assignment created.');
    load();
  }

  async function remove(a) {
    if (!window.confirm(`Delete assignment "${a.title}" and all submissions?`)) return;
    const { error } = await supabase.from('assignments').delete().eq('id', a.id);
    setNotice(error ? error.message : 'Assignment deleted.');
    load();
  }

  return (
    <div className="grid-2">
      <form className="card form form-card" onSubmit={create}>
        <h3>New assignment</h3>
        <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
        <label>Instructions<textarea value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} /></label>
        <label>Deadline<input type="datetime-local" value={form.due_at} onChange={(e) => setForm({ ...form, due_at: e.target.value })} /></label>
        <label>Maximum marks<input type="number" min="1" value={form.max_marks} onChange={(e) => setForm({ ...form, max_marks: e.target.value })} /></label>
        <div className="form-actions"><button className="btn btn-primary">Create assignment</button></div>
      </form>

      <div className="card form-card">
        <h3>Assignments in this course</h3>
        <ul className="list">
          {items.map((a) => (
            <li key={a.id} className="row-item">
              <span>{a.title} <span className="muted small">· {a.due_at ? `due ${new Date(a.due_at).toLocaleString()}` : 'no deadline'} · {a.max_marks} marks</span></span>
              <button className="btn btn-ghost btn-sm" onClick={() => remove(a)}>Delete</button>
            </li>
          ))}
          {!items.length && <li>No assignments yet.</li>}
        </ul>
        {notice && <p className="notice">{notice}</p>}
      </div>
    </div>
  );
}
