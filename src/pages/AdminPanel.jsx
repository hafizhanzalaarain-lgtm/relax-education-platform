import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';

const TABS = ['Users', 'Courses', 'Settings'];

export default function AdminPanel() {
  const { role } = useAuth();
  const isSuper = role === 'super_admin';
  const [tab, setTab] = useState('Users');

  return (
    <section className="container section">
      <div className="section-head">
        <span className="pill">{isSuper ? 'Super Admin' : 'Admin'} panel</span>
        <h2>Academy management</h2>
        <p>Manage users, courses and academy settings.</p>
      </div>

      <div className="tabs">
        {TABS.filter((t) => t !== 'Settings' || isSuper).map((t) => (
          <button key={t} className={`tab ${tab === t ? 'active' : ''}`} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>

      {tab === 'Users' && <UsersTab isSuper={isSuper} />}
      {tab === 'Courses' && <CoursesTab />}
      {tab === 'Settings' && isSuper && <SettingsTab />}
    </section>
  );
}

// ---------- Users ----------
function UsersTab({ isSuper }) {
  const [users, setUsers] = useState([]);
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');

  async function load() {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, role, is_active, created_at')
      .order('created_at', { ascending: false });
    if (error) setNotice(error.message);
    else setUsers(data ?? []);
  }

  useEffect(() => { load(); }, []);

  async function changeRole(id, newRole) {
    const { error } = await supabase.from('profiles').update({ role: newRole }).eq('id', id);
    setNotice(error ? error.message : 'Role updated.');
    load();
  }

  async function toggleActive(user) {
    const { error } = await supabase.from('profiles').update({ is_active: !user.is_active }).eq('id', user.id);
    setNotice(error ? error.message : 'Account status updated.');
    load();
  }

  // Admins can only assign student and teacher. Super Admin can assign any role.
  const assignable = (u) => {
    if (isSuper) return ['student', 'teacher', 'admin', 'super_admin'];
    if (u.role === 'super_admin' || u.role === 'admin') return [u.role];
    return ['student', 'teacher'];
  };

  const filtered = users.filter((u) =>
    (u.full_name || '').toLowerCase().includes(query.toLowerCase()) || u.role.includes(query.toLowerCase()));

  return (
    <div className="card form-card">
      <div className="toolbar">
        <input placeholder="Search by name or role" value={query} onChange={(e) => setQuery(e.target.value)} />
        <span className="muted">{users.length} users</span>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr><th>Name</th><th>Role</th><th>Status</th><th>Joined</th><th></th></tr>
          </thead>
          <tbody>
            {filtered.map((u) => (
              <tr key={u.id}>
                <td>{u.full_name || 'No name'}</td>
                <td>
                  <select value={u.role} onChange={(e) => changeRole(u.id, e.target.value)} disabled={assignable(u).length === 1}>
                    {assignable(u).map((r) => <option key={r} value={r}>{r.replace('_', ' ')}</option>)}
                  </select>
                </td>
                <td><span className={`pill ${u.is_active ? 'ok' : 'warn'}`}>{u.is_active ? 'Active' : 'Disabled'}</span></td>
                <td>{new Date(u.created_at).toLocaleDateString()}</td>
                <td>
                  <button className="btn btn-ghost btn-sm" onClick={() => toggleActive(u)}>
                    {u.is_active ? 'Disable' : 'Enable'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {notice && <p className="notice">{notice}</p>}
      <p className="muted small">
        New teachers and admins register on the site first, then their role is changed here.
      </p>
    </div>
  );
}

// ---------- Courses ----------
function CoursesTab() {
  const [courses, setCourses] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ title: '', description: '', level: '', price: 0, teacher_id: '', is_published: false });

  async function load() {
    const [c, t] = await Promise.all([
      supabase.from('courses').select('id, title, level, price, is_published, teacher_id').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, full_name').in('role', ['teacher', 'admin', 'super_admin']),
    ]);
    if (c.error) setNotice(c.error.message);
    setCourses(c.data ?? []);
    setTeachers(t.data ?? []);
  }

  useEffect(() => { load(); }, []);

  async function createCourse(e) {
    e.preventDefault();
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase.from('courses').insert({
      ...form,
      price: Number(form.price) || 0,
      teacher_id: form.teacher_id || null,
      created_by: auth.user.id,
    });
    if (error) return setNotice(error.message);
    setNotice('Course created.');
    setForm({ title: '', description: '', level: '', price: 0, teacher_id: '', is_published: false });
    load();
  }

  async function togglePublish(course) {
    const { error } = await supabase.from('courses').update({ is_published: !course.is_published }).eq('id', course.id);
    setNotice(error ? error.message : 'Course updated.');
    load();
  }

  return (
    <div className="grid-2">
      <form className="card form form-card" onSubmit={createCourse}>
        <h3>New course</h3>
        <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
        <label>Description<textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <label>Level<input placeholder="Beginner, Intermediate, IELTS..." value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} /></label>
        <label>Price (PKR)<input type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
        <label>Teacher
          <select value={form.teacher_id} onChange={(e) => setForm({ ...form, teacher_id: e.target.value })}>
            <option value="">Unassigned</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name || t.id}</option>)}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={form.is_published} onChange={(e) => setForm({ ...form, is_published: e.target.checked })} />
          Publish now
        </label>
        <div className="form-actions"><button className="btn btn-primary">Create course</button></div>
      </form>

      <div className="card form-card">
        <h3>All courses</h3>
        <ul className="list">
          {courses.map((c) => (
            <li key={c.id} className="row-item">
              <span>{c.title} <span className="muted">· {c.level || 'General'}</span></span>
              <button className="btn btn-ghost btn-sm" onClick={() => togglePublish(c)}>
                {c.is_published ? 'Unpublish' : 'Publish'}
              </button>
            </li>
          ))}
          {!courses.length && <li>No courses yet.</li>}
        </ul>
        {notice && <p className="notice">{notice}</p>}
      </div>
    </div>
  );
}

// ---------- Settings (Super Admin only) ----------
function SettingsTab() {
  const [enabled, setEnabled] = useState(null);
  const [notice, setNotice] = useState('');

  async function load() {
    const { data, error } = await supabase.from('settings').select('value').eq('key', 'teacher_panel_enabled').single();
    if (error) return setNotice(error.message);
    setEnabled(data.value === true);
  }

  useEffect(() => { load(); }, []);

  async function toggle() {
    const next = !enabled;
    const { error } = await supabase.from('settings')
      .upsert({ key: 'teacher_panel_enabled', value: next, updated_at: new Date().toISOString() });
    if (error) return setNotice(error.message);
    setEnabled(next);
    setNotice(next ? 'Teacher panel is ON. Teachers can log in and manage their classes.' : 'Teacher panel is OFF. Admins handle teacher work.');
  }

  return (
    <div className="card form-card">
      <h3>Teacher panel</h3>
      <p className="muted">When this is off, teachers cannot log in to manage content. Admins do their work instead.</p>
      <div className="toggle-row">
        <span>{enabled === null ? 'Loading...' : enabled ? 'Enabled' : 'Disabled'}</span>
        <button className={`btn ${enabled ? 'btn-ghost' : 'btn-primary'}`} onClick={toggle} disabled={enabled === null}>
          {enabled ? 'Turn off' : 'Turn on'}
        </button>
      </div>
      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}
