import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';

// Teachers schedule their own classes for their own batches. Admins see every class in the Classes section;
// students see the schedule of their batch on Live classes.
export default function TeacherClasses() {
  const { session } = useAuth();
  const me = session?.user?.id;
  const [batches, setBatches] = useState([]);
  const [classes, setClasses] = useState([]);
  const [form, setForm] = useState({ batch_id: '', title: '', starts_at: '', duration_minutes: 60 });
  const [notice, setNotice] = useState('');

  async function load() {
    if (!me) return;
    const [b, c] = await Promise.all([
      supabase.from('batches').select('id, name, course_id, status, courses(title)').eq('teacher_id', me).order('name'),
      supabase.from('classes').select('id, title, starts_at, duration_minutes, status, batch_id, batches(name)')
        .eq('teacher_id', me).not('batch_id', 'is', null).order('starts_at', { ascending: false }).limit(200),
    ]);
    if (b.error) return setNotice(b.error.message);
    if (c.error) return setNotice(c.error.message);
    setBatches(b.data ?? []);
    setClasses(c.data ?? []);
    setForm((f) => ({ ...f, batch_id: f.batch_id || b.data?.[0]?.id || '' }));
  }

  useEffect(() => { load(); }, [me]);

  async function create(e) {
    e.preventDefault();
    const batch = batches.find((b) => b.id === form.batch_id);
    if (!batch) return setNotice('Choose one of your batches.');
    if (!form.title.trim() || !form.starts_at) return setNotice('Enter a title and start time.');
    const { error } = await supabase.from('classes').insert({
      batch_id: batch.id,
      course_id: batch.course_id,
      teacher_id: me,
      title: form.title.trim(),
      starts_at: new Date(form.starts_at).toISOString(),
      duration_minutes: Number(form.duration_minutes) || 60,
      status: 'scheduled',
    });
    setNotice(error ? error.message : 'Class scheduled. Students of this batch can see it now.');
    if (!error) setForm({ ...form, title: '', starts_at: '' });
    load();
  }

  async function setStatus(c, status) {
    const { error } = await supabase.from('classes').update({ status }).eq('id', c.id);
    setNotice(error ? error.message : `Class ${status}.`);
    load();
  }

  return (
    <section className="section-stack">
      <h2 className="page-title">My classes</h2>
      <form className="card2 form" onSubmit={create}>
        <h3>Schedule a class</h3>
        <label>Batch
          <select value={form.batch_id} onChange={(e) => setForm({ ...form, batch_id: e.target.value })} required>
            {!batches.length && <option value="">No batches assigned to you yet</option>}
            {batches.map((b) => <option key={b.id} value={b.id}>{b.courses?.title} · {b.name}</option>)}
          </select>
        </label>
        <label>Class title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required minLength={3} /></label>
        <label>Starts at<input type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} required /></label>
        <label>Duration (minutes)<input type="number" min="15" max="240" value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })} /></label>
        <div className="form-actions"><button className="btn btn-primary" disabled={!batches.length}>Schedule class</button></div>
      </form>

      <div className="card2">
        <h3>Scheduled and past classes</h3>
        <ul className="list">
          {classes.map((c) => (
            <li key={c.id} className="batch-row">
              <div>
                <strong>{c.title}</strong>
                <div className="muted small">{c.batches?.name} · {new Date(c.starts_at).toLocaleString()} · {c.duration_minutes} min · {c.status}</div>
              </div>
              <div className="row-actions">
                {c.status !== 'cancelled' && <Link className="btn btn-ghost btn-sm" to={`/live/${c.id}`}>Open room</Link>}
                {c.status === 'scheduled' && <button className="btn btn-ghost btn-sm" onClick={() => setStatus(c, 'cancelled')}>Cancel</button>}
              </div>
            </li>
          ))}
          {!classes.length && <li className="muted">No classes yet.</li>}
        </ul>
      </div>
      {notice && <p className="notice">{notice}</p>}
    </section>
  );
}
