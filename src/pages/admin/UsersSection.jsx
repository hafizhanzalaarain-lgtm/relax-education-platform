import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';

// Users & Roles. Admins may assign student and teacher. Only Super Admin may touch admin and super admin,
// create accounts, and delete accounts. Account creation and deletion go through the admin-users Edge Function,
// which holds the service key on the server.
const ROLE_OF_FILTER = { teacher: ['teacher'], student: ['student'], staff: ['admin', 'super_admin'] };
const TITLE_OF_FILTER = { teacher: 'Teachers', student: 'Students', staff: 'Admin Staff' };

export default function UsersSection({ isSuper, roleFilter = null }) {
  const { session } = useAuth();
  const myId = session?.user?.id;
  const [users, setUsers] = useState([]);
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [form, setForm] = useState({ email: '', password: '', full_name: '', role: roleFilter === 'teacher' ? 'teacher' : 'student' });

  useEffect(() => {
    setForm((f) => ({ ...f, role: roleFilter === 'teacher' ? 'teacher' : roleFilter === 'staff' ? 'admin' : 'student' }));
  }, [roleFilter]);
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, role, is_active, created_at')
      .order('created_at', { ascending: false });
    if (error) setNotice(error.message);
    else setUsers(data ?? []);
  }

  useEffect(() => { load(); }, []);

  // Super Admin accounts are locked everywhere in this panel (role, status, delete), and nobody can change their own row.
  const isLocked = (u) => u.role === 'super_admin' || u.id === myId;

  async function changeRole(user, newRole) {
    if (isLocked(user)) return setNotice('Super Admin accounts cannot be changed here.');
    const { error } = await supabase.from('profiles').update({ role: newRole }).eq('id', user.id);
    setNotice(error ? error.message : 'Role updated.');
    load();
  }

  async function toggleActive(user) {
    if (isLocked(user)) return setNotice('Super Admin accounts cannot be disabled here.');
    const { error } = await supabase.from('profiles').update({ is_active: !user.is_active }).eq('id', user.id);
    setNotice(error ? error.message : 'Account status updated.');
    load();
  }

  async function callAdminFunction(body) {
    const { data, error } = await supabase.functions.invoke('admin-users', { body });
    if (error) {
      // Edge Function errors carry the JSON body in error.context
      let message = error.message;
      try {
        const payload = await error.context?.json?.();
        if (payload?.error) message = payload.error;
      } catch { /* keep generic message */ }
      throw new Error(message);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }

  async function createAccount(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await callAdminFunction({ action: 'create', ...form });
      setNotice(`Account created for ${form.email}.`);
      setForm({ email: '', password: '', full_name: '', role: 'student' });
      load();
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount(user) {
    if (isLocked(user)) return setNotice('Super Admin accounts cannot be deleted.');
    if (!window.confirm(`Delete ${user.full_name || 'this user'} permanently? This cannot be undone.`)) return;
    try {
      await callAdminFunction({ action: 'delete', user_id: user.id });
      setNotice('Account deleted.');
      load();
    } catch (err) {
      setNotice(err.message);
    }
  }

  const assignable = (u) => {
    if (isSuper) return ['student', 'teacher', 'admin', 'super_admin'];
    if (u.role === 'super_admin' || u.role === 'admin') return [u.role];
    return ['student', 'teacher'];
  };

  const q = query.toLowerCase();
  const inFilter = (u) => !roleFilter || ROLE_OF_FILTER[roleFilter].includes(u.role);
  const filtered = users
    .filter(inFilter)
    .filter((u) => (u.full_name || '').toLowerCase().includes(q) || u.role.includes(q));

  return (
    <div className="card form-card">
      {isSuper && (
        <form onSubmit={createAccount} className="card form form-card">
          <h3>Create account</h3>
          <div className="grid-2">
            <label>Full name<input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></label>
            <label>Email<input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
            <label>Temporary password<input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
            <label>Role
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="student">Student</option>
                <option value="teacher">Teacher</option>
                <option value="admin">Admin</option>
                <option value="super_admin">Super Admin</option>
              </select>
            </label>
          </div>
          <button className="btn" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        </form>
      )}

      <div className="toolbar">
        <input placeholder="Search by name or role" value={query} onChange={(e) => setQuery(e.target.value)} />
        <span className="muted">{filtered.length} {roleFilter ? TITLE_OF_FILTER[roleFilter].toLowerCase() : 'users'}</span>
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
                  <select value={u.role} onChange={(e) => changeRole(u, e.target.value)}
                    disabled={isLocked(u) || assignable(u).length === 1}>
                    {assignable(u).map((r) => <option key={r} value={r}>{r.replace('_', ' ')}</option>)}
                  </select>
                </td>
                <td>
                  <span className={`pill ${u.is_active ? 'ok' : 'warn'}`}>{u.is_active ? 'Active' : 'Disabled'}</span>
                  {u.role === 'super_admin' && <span className="pill"> Protected</span>}
                  {u.id === myId && <span className="pill"> You</span>}
                </td>
                <td>{new Date(u.created_at).toLocaleDateString()}</td>
                <td className="row-actions">
                  {isLocked(u) ? <span className="muted small">Locked</span> : <>
                    <button className="btn btn-ghost btn-sm" onClick={() => toggleActive(u)}>
                      {u.is_active ? 'Disable' : 'Enable'}
                    </button>
                    {isSuper && <button className="btn btn-ghost btn-sm" onClick={() => deleteAccount(u)}>Delete</button>}
                  </>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {notice && <p className="notice">{notice}</p>}
      <p className="muted small">Disabled accounts cannot log in. Deleting an account removes its login and profile permanently.</p>
    </div>
  );
}
