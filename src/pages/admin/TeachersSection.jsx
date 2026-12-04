import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { UserPlus, Pencil, Trash2, Search } from '../../components/icons.js';

// Teachers page inside the admin panel. Admin can add, edit, enable/disable, assign batches, and delete teachers.
// Creating and deleting accounts go through the admin-users Edge Function (service key stays on the server).
export default function TeachersSection() {
  const { role, session } = useAuth();
  const isSuper = role === 'super_admin';
  const [teachers, setTeachers] = useState([]);
  const [batches, setBatches] = useState([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ full_name: '', email: '', password: '' });
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const [t, b] = await Promise.all([
      supabase.from('profiles').select('id, full_name, is_active, created_at').eq('role', 'teacher').order('created_at', { ascending: false }),
      supabase.from('batches').select('id, name, teacher_id, courses(title)').order('name'),
    ]);
    if (t.error) setNotice(t.error.message);
    else setTeachers(t.data ?? []);
    setBatches(b.data ?? []);
  }

  useEffect(() => { load(); }, []);

  const batchesOf = (id) => batches.filter((b) => b.teacher_id === id);

  const visible = useMemo(() => teachers.filter((t) => {
    const okName = !q.trim() || (t.full_name || '').toLowerCase().includes(q.trim().toLowerCase());
    const okStatus = status === 'all' || (status === 'active' ? t.is_active : !t.is_active);
    return okName && okStatus;
  }), [teachers, q, status]);

  async function callFn(body) {
    const { data, error } = await supabase.functions.invoke('admin-users', { body });
    if (error) {
      let message = error.message;
      try { const p = await error.context?.json?.(); if (p?.error) message = p.error; } catch { /* keep message */ }
      throw new Error(message);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }

  async function addTeacher(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await callFn({ action: 'create', role: 'teacher', ...form });
      setNotice(`Teacher ${form.full_name || form.email} added.`);
      setForm({ full_name: '', email: '', password: '' });
      setAdding(false);
      load();
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit(e) {
    e.preventDefault();
    const { error } = await supabase.from('profiles').update({ full_name: editing.full_name }).eq('id', editing.id);
    setNotice(error ? error.message : 'Teacher updated.');
    if (!error) setEditing(null);
    load();
  }

  async function toggleActive(t) {
    const { error } = await supabase.from('profiles').update({ is_active: !t.is_active }).eq('id', t.id);
    setNotice(error ? error.message : (t.is_active ? 'Teacher disabled. They cannot log in.' : 'Teacher enabled.'));
    load();
  }

  async function assignBatch(t, batchId) {
    // Unassign from this teacher's current batches, then assign the chosen one.
    const current = batchesOf(t.id).map((b) => b.id);
    if (current.length) await supabase.from('batches').update({ teacher_id: null }).in('id', current);
    if (batchId) {
      const { error } = await supabase.from('batches').update({ teacher_id: t.id }).eq('id', batchId);
      setNotice(error ? error.message : 'Batch assigned.');
    } else {
      setNotice('Batches cleared for this teacher.');
    }
    load();
  }

  async function remove(t) {
    if (!window.confirm(`Delete ${t.full_name || 'this teacher'} permanently? Their batches will be left without a teacher.`)) return;
    try {
      await callFn({ action: 'delete', user_id: t.id });
      setNotice('Teacher deleted.');
      load();
    } catch (err) {
      setNotice(err.message);
    }
  }

  return (
    <div className="section-stack">
      <div className="toolbar">
        <div className="ad-search-wrap">
          <Search size={16} aria-hidden="true" />
          <input placeholder="Search teachers…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search teachers" />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
          <option value="all">All status</option>
          <option value="active">Active</option>
          <option value="disabled">Disabled</option>
        </select>
        <button className="ad-add" onClick={() => setAdding((v) => !v)}><UserPlus size={16} /> Add Teacher</button>
      </div>

      {adding && (
        <form onSubmit={addTeacher} className="card2 form">
          <h3>Add a teacher</h3>
          <div className="form-grid">
            <label>Full name<input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></label>
            <label>Email<input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
            <label>Temporary password<input type="password" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
          </div>
          <div className="row-actions">
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Create teacher'}</button>
            <button type="button" className="btn btn-ghost" onClick={() => setAdding(false)}>Cancel</button>
          </div>
        </form>
      )}

      {editing && (
        <form onSubmit={saveEdit} className="card2 form">
          <h3>Edit teacher</h3>
          <label>Full name<input required value={editing.full_name || ''} onChange={(e) => setEditing({ ...editing, full_name: e.target.value })} /></label>
          <div className="row-actions">
            <button className="btn btn-primary">Save</button>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form>
      )}

      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>#</th><th>Teacher</th><th>Batch</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {visible.length === 0 && <tr><td colSpan={5} className="muted">No teachers found.</td></tr>}
            {visible.map((t, i) => {
              const mine = batchesOf(t.id);
              return (
                <tr key={t.id}>
                  <td>{i + 1}</td>
                  <td>{t.full_name || 'No name'}{t.id === session?.user?.id ? ' (you)' : ''}</td>
                  <td>
                    <select value={mine[0]?.id || ''} onChange={(e) => assignBatch(t, e.target.value)} aria-label={`Batch for ${t.full_name}`}>
                      <option value="">No batch</option>
                      {batches.filter((b) => !b.teacher_id || b.teacher_id === t.id).map((b) => (
                        <option key={b.id} value={b.id}>{b.name}{b.courses?.title ? ` · ${b.courses.title}` : ''}</option>
                      ))}
                    </select>
                  </td>
                  <td><span className={`pill ${t.is_active ? 'ok' : 'warn'}`}>{t.is_active ? 'Active' : 'Disabled'}</span></td>
                  <td className="row-actions">
                    <button className="btn btn-ghost btn-sm" onClick={() => setEditing({ ...t })} aria-label="Edit"><Pencil size={14} /> Edit</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => toggleActive(t)}>{t.is_active ? 'Disable' : 'Enable'}</button>
                    {isSuper && <button className="btn btn-ghost btn-sm" onClick={() => remove(t)} aria-label="Delete"><Trash2 size={14} /> Delete</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {notice && <p className="notice">{notice}</p>}
      {batches.length === 0 && <p className="muted small">No batches yet. Create batches under Courses to assign teachers.</p>}
    </div>
  );
}
