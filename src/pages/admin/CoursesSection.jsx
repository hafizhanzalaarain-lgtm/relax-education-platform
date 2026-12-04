import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';
import BatchesManager from '../../components/admin/BatchesManager.jsx';

const blank = { title: '', description: '', level: '', price: 0, teacher_id: '', is_published: false };

// Courses: create, edit, publish or unpublish, delete.
export default function CoursesSection() {
  const { role, session } = useAuth();
  const [courses, setCourses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [form, setForm] = useState(blank);
  const [editingId, setEditingId] = useState(null);
  const [notice, setNotice] = useState('');
  const [batchCourse, setBatchCourse] = useState(null);

  async function load() {
    const [c, t] = await Promise.all([
      supabase.from('courses').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, full_name').in('role', ['teacher', 'admin', 'super_admin']),
    ]);
    if (c.error) setNotice(c.error.message);
    setCourses(c.data ?? []);
    setTeachers(t.data ?? []);
  }

  useEffect(() => { load(); }, []);

  function startEdit(c) {
    setEditingId(c.id);
    setForm({
      title: c.title, description: c.description || '', level: c.level || '',
      price: c.price ?? 0, teacher_id: c.teacher_id || '', is_published: c.is_published,
    });
  }

  function reset() {
    setEditingId(null);
    setForm(blank);
  }

  async function save(e) {
    e.preventDefault();
    const payload = {
      ...form,
      price: Number(form.price) || 0,
      // A teacher always owns the courses they create
      teacher_id: role === 'teacher' ? session.user.id : (form.teacher_id || null),
    };
    let error;
    if (editingId) {
      ({ error } = await supabase.from('courses').update(payload).eq('id', editingId));
    } else {
      const { data: auth } = await supabase.auth.getUser();
      ({ error } = await supabase.from('courses').insert({ ...payload, created_by: auth.user.id }));
    }
    if (error) return setNotice(error.message);
    setNotice(editingId ? 'Course updated.' : 'Course created.');
    reset();
    load();
  }

  async function togglePublish(c) {
    const { error } = await supabase.from('courses').update({ is_published: !c.is_published }).eq('id', c.id);
    setNotice(error ? error.message : (c.is_published ? 'Course unpublished.' : 'Course published.'));
    load();
  }

  async function remove(c) {
    if (!window.confirm(`Delete "${c.title}"? Its materials, assignments and quizzes will be removed too.`)) return;
    const { error } = await supabase.from('courses').delete().eq('id', c.id);
    setNotice(error ? error.message : 'Course deleted.');
    if (editingId === c.id) reset();
    load();
  }

  return (
    <>
    <div className="grid-2">
      <form className="card form form-card" onSubmit={save}>
        <h3>{editingId ? 'Edit course' : 'New course'}</h3>
        <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
        <label>Description<textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <label>Level
          <select value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
            <option value="">Select level</option>
            <option>Beginner</option><option>Intermediate</option><option>Advanced</option>
          </select>
        </label>
        <label>Price (PKR, 0 means free)<input type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
        <label>Teacher
          <select value={form.teacher_id} onChange={(e) => setForm({ ...form, teacher_id: e.target.value })}>
            <option value="">Unassigned</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name || t.id}</option>)}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={form.is_published} onChange={(e) => setForm({ ...form, is_published: e.target.checked })} />
          Published (visible to students)
        </label>
        <div className="form-actions">
          {editingId && <button type="button" className="btn btn-ghost" onClick={reset}>Cancel</button>}
          <button className="btn btn-primary">{editingId ? 'Save changes' : 'Create course'}</button>
        </div>
      </form>

      <div className="card form-card">
        <h3>All courses <span className="muted small">({courses.length})</span></h3>
        <ul className="list">
          {courses.map((c) => (
            <li key={c.id} className="row-item">
              <span>{c.title} <span className="muted">· {c.level || 'General'} · {c.price > 0 ? `PKR ${c.price}` : 'Free'}</span></span>
              <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button className="btn btn-ghost btn-sm" onClick={() => setBatchCourse(batchCourse?.id === c.id ? null : c)}>Batches</button>
                <button className="btn btn-ghost btn-sm" onClick={() => startEdit(c)}>Edit</button>
                <button className="btn btn-ghost btn-sm" onClick={() => togglePublish(c)}>{c.is_published ? 'Unpublish' : 'Publish'}</button>
                <button className="btn btn-ghost btn-sm" onClick={() => remove(c)}>Delete</button>
              </span>
            </li>
          ))}
          {!courses.length && <li>No courses yet.</li>}
        </ul>
        {notice && <p className="notice">{notice}</p>}
      </div>
    </div>
    {batchCourse && (
      <div className="card form-card">
        <BatchesManager course={batchCourse} />
      </div>
    )}
    </>
  );
}
