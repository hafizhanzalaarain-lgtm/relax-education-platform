import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';

// Teacher lessons editor for courses the teacher teaches (course owner or batch teacher).
// Lessons are written as plain text. Unpublished lessons stay hidden from students.
export default function LessonsEditor() {
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState('');
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ title: '', body: '' });
  const [notice, setNotice] = useState('');

  useEffect(() => {
    supabase.from('courses').select('id, title').order('title').then(({ data, error }) => {
      if (error) return setNotice(error.message);
      setCourses(data ?? []);
      setCourseId((cur) => cur || data?.[0]?.id || '');
    });
  }, []);

  async function load() {
    if (!courseId) return setItems([]);
    const { data, error } = await supabase.from('lessons').select('*').eq('course_id', courseId).order('position');
    if (error) return setNotice(error.message);
    setItems(data ?? []);
  }

  useEffect(() => { load(); }, [courseId]);

  async function add(e) {
    e.preventDefault();
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase.from('lessons').insert({
      course_id: courseId, title: form.title.trim(), body: form.body.trim(),
      position: items.length + 1, created_by: auth.user.id,
    });
    setNotice(error ? error.message : 'Lesson added as a draft.');
    if (!error) setForm({ title: '', body: '' });
    load();
  }

  async function togglePublish(l) {
    const { error } = await supabase.from('lessons').update({ published: !l.published }).eq('id', l.id);
    setNotice(error ? error.message : (l.published ? 'Lesson hidden from students.' : 'Lesson published.'));
    load();
  }

  async function move(l, dir) {
    const other = items[items.indexOf(l) + dir];
    if (!other) return;
    await supabase.from('lessons').update({ position: other.position }).eq('id', l.id);
    await supabase.from('lessons').update({ position: l.position }).eq('id', other.id);
    load();
  }

  async function remove(l) {
    if (!window.confirm(`Delete lesson "${l.title}"?`)) return;
    const { error } = await supabase.from('lessons').delete().eq('id', l.id);
    setNotice(error ? error.message : 'Lesson deleted.');
    load();
  }

  return (
    <section className="section-stack">
      <div className="card2 form">
        <label>Course
          <select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            {!courses.length && <option value="">No courses</option>}
            {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
      </div>

      <form className="card2 form" onSubmit={add}>
        <h3>New lesson</h3>
        <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required minLength={2} maxLength={160} /></label>
        <label>Lesson text<textarea rows={6} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} maxLength={20000} /></label>
        <div className="form-actions"><button className="btn btn-primary" disabled={!courseId}>Add lesson</button></div>
      </form>

      <div className="card2">
        <ul className="list">
          {items.map((l) => (
            <li key={l.id} className="batch-row">
              <span><strong>{l.position}. {l.title}</strong> <span className="muted small">· {l.published ? 'published' : 'draft'}</span></span>
              <span className="row-actions">
                <button className="btn btn-ghost btn-sm" onClick={() => move(l, -1)} disabled={items.indexOf(l) === 0}>Up</button>
                <button className="btn btn-ghost btn-sm" onClick={() => move(l, 1)} disabled={items.indexOf(l) === items.length - 1}>Down</button>
                <button className="btn btn-ghost btn-sm" onClick={() => togglePublish(l)}>{l.published ? 'Hide' : 'Publish'}</button>
                <button className="btn btn-ghost btn-sm" onClick={() => remove(l)}>Delete</button>
              </span>
            </li>
          ))}
          {!items.length && <li className="muted">No lessons yet.</li>}
        </ul>
      </div>
      {notice && <p className="notice">{notice}</p>}
    </section>
  );
}
