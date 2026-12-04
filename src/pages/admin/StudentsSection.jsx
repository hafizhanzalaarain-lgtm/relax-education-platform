import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { UserPlus, Pencil, Trash2, Search } from '../../components/icons.js';

// Students page inside the admin panel: add, edit name, enable or disable, add to or remove from batches, delete.
// Account creation and deletion go through the admin-users Edge Function.
export default function StudentsSection() {
  const { role, session } = useAuth();
  const isSuper = role === 'super_admin';
  const [students, setStudents] = useState([]);
  const [batches, setBatches] = useState([]);
  const [memberships, setMemberships] = useState([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ full_name: '', email: '', password: '' });
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const [s, b, m] = await Promise.all([
      supabase.from('profiles').select('id, full_name, is_active, created_at').eq('role', 'student').order('created_at', { ascending: false }),
      supabase.from('batches').select('id, name, course_id, courses(title)').order('name'),
      supabase.from('batch_enrollments').select('batch_id, student_id'),
    ]);
    if (s.error) setNotice(s.error.message);
    else setStudents(s.data ?? []);
    setBatches(b.data ?? []);
    setMemberships(m.data ?? []);
  }

  useEffect(() => { load(); }, []);

  const batchOf = useMemo(() => {
    const byId = Object.fromEntries(batches.map((b) => [b.id, b]));
    return (studentId) => memberships
      .filter((m) => m.student_id === studentId)
      .map((m) => byId[m.batch_id])
      .filter(Boolean);
  }, [batches, memberships]);

  const visible = useMemo(() => students.filter((s) => {
    const okName = !q.trim() || (s.full_name || '').toLowerCase().includes(q.trim().toLowerCase());
    const okStatus = status === 'all' || (status === 'active' ? s.is_active : !s.is_active);
    return okName && okStatus;
  }), [students, q, status]);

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

  async function addStudent(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await callFn({ action: 'create', role: 'student', ...form });
      setNotice(`Student ${form.full_name || form.email} added.`);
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
    setNotice(error ? error.message : 'Student updated.');
    if (!error) setEditing(null);
    load();
  }

  async function toggleActive(s) {
    const { error } = await supabase.from('profiles').update({ is_active: !s.is_active }).eq('id', s.id);
    setNotice(error ? error.message : (s.is_active ? 'Student disabled. They cannot log in.' : 'Student enabled.'));
    load();
  }

  async function addToBatch(s, batchId) {
    if (!batchId) return;
    const { error } = await supabase.from('batch_enrollments').insert({ batch_id: batchId, student_id: s.id });
    setNotice(error ? error.message : 'Student added to batch.');
    load();
  }

  async function removeFromBatch(s, batchId) {
    const { error } = await supabase.from('batch_enrollments').delete().eq('batch_id', batchId).eq('student_id', s.id);
    setNotice(error ? error.message : 'Student removed from batch.');
    load();
  }

  async function remove(s) {
    if (!window.confirm(`Delete ${s.full_name || 'this student'} permanently? Their enrollments and results will be removed.`)) return;
    try {
      await callFn({ action: 'delete', user_id: s.id });
      setNotice('Student deleted.');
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
          <input placeholder="Search students…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search students" />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
          <option value="all">All status</option>
          <option value="active">Active</option>
          <option value="disabled">Disabled</option>
        </select>
        <button className="ad-add" onClick={() => setAdding((v) => !v)}><UserPlus size={16} /> Add Student</button>
      </div>

      {adding && (
        <form onSubmit={addStudent} className="card2 form">
          <h3>Add a student</h3>
          <div className="form-grid">
            <label>Full name<input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></label>
            <label>Email<input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
            <label>Temporary password<input type="password" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
          </div>
          <div className="row-actions">
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Create student'}</button>
            <button type="button" className="btn btn-ghost" onClick={() => setAdding(false)}>Cancel</button>
          </div>
        </form>
      )}

      {editing && (
        <form onSubmit={saveEdit} className="card2 form">
          <h3>Edit student</h3>
          <label>Full name<input required value={editing.full_name || ''} onChange={(e) => setEditing({ ...editing, full_name: e.target.value })} /></label>
          <div className="row-actions">
            <button className="btn btn-primary">Save</button>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form>
      )}

      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>#</th><th>Student</th><th>Batches</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {visible.length === 0 && <tr><td colSpan={5} className="muted">No students found.</td></tr>}
            {visible.map((s, i) => {
              const mine = batchOf(s.id);
              const mineIds = new Set(mine.map((b) => b.id));
              return (
                <tr key={s.id}>
                  <td>{i + 1}</td>
                  <td>{s.full_name || 'No name'}{s.id === session?.user?.id ? ' (you)' : ''}</td>
                  <td>
                    <div className="row-actions">
                      {mine.map((b) => (
                        <span key={b.id} className="pill">{b.name} · {b.courses?.title}
                          <button className="chip-x" onClick={() => removeFromBatch(s, b.id)} aria-label={`Remove from ${b.name}`}>×</button>
                        </span>
                      ))}
                      <select value="" onChange={(e) => addToBatch(s, e.target.value)} aria-label={`Add ${s.full_name} to a batch`}>
                        <option value="">+ Add to batch</option>
                        {batches.filter((b) => !mineIds.has(b.id)).map((b) => (
                          <option key={b.id} value={b.id}>{b.name}{b.courses?.title ? ` · ${b.courses.title}` : ''}</option>
                        ))}
                      </select>
                    </div>
                  </td>
                  <td><span className={`pill ${s.is_active ? 'ok' : 'warn'}`}>{s.is_active ? 'Active' : 'Disabled'}</span></td>
                  <td className="row-actions">
                    <button className="btn btn-ghost btn-sm" onClick={() => setEditing({ ...s })}><Pencil size={14} /> Edit</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => toggleActive(s)}>{s.is_active ? 'Disable' : 'Enable'}</button>
                    {isSuper && <button className="btn btn-ghost btn-sm" onClick={() => remove(s)}><Trash2 size={14} /> Delete</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}
