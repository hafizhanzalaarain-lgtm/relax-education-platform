import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';

// Users & Roles. Admins may assign student and teacher. Only Super Admin may touch admin and super admin.
export default function UsersSection({ isSuper }) {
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

  const assignable = (u) => {
    if (isSuper) return ['student', 'teacher', 'admin', 'super_admin'];
    if (u.role === 'super_admin' || u.role === 'admin') return [u.role];
    return ['student', 'teacher'];
  };

  const q = query.toLowerCase();
  const filtered = users.filter((u) => (u.full_name || '').toLowerCase().includes(q) || u.role.includes(q));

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
      <p className="muted small">New teachers and admins register on the site first, then their role is changed here.</p>
    </div>
  );
}
