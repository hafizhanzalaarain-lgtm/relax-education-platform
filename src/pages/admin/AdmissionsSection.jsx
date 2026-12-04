import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import AdmissionSettings from './AdmissionSettings.jsx';

const STATUSES = ['pending', 'contacted', 'accepted', 'rejected'];

// Review online admission applications. Admins update status; Super Admin can also delete.
export default function AdmissionsSection({ isSuper }) {
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState('pending');
  const [notice, setNotice] = useState('');

  async function load() {
    let q = supabase.from('admissions').select('*').order('created_at', { ascending: false });
    if (filter !== 'all') q = q.eq('status', filter);
    const { data, error } = await q;
    if (error) return setNotice(error.message);
    setRows(data ?? []);
  }

  useEffect(() => { load(); }, [filter]);

  async function setStatus(row, status) {
    const { error } = await supabase.from('admissions').update({ status }).eq('id', row.id);
    setNotice(error ? error.message : `Status set to ${status}.`);
    load();
  }

  async function remove(row) {
    if (!window.confirm(`Delete application of ${row.full_name}?`)) return;
    const { error } = await supabase.from('admissions').delete().eq('id', row.id);
    setNotice(error ? error.message : 'Application deleted.');
    load();
  }

  return (
    <div className="section-stack">
      <AdmissionSettings />
      <div className="row-item">
        <label>Show
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <span className="muted small">{rows.length} application(s)</span>
      </div>

      <div className="card form-card">
        <table className="table">
          <thead>
            <tr><th>Student</th><th>Guardian</th><th>Contact</th><th>Class / course</th><th>Applied</th><th>Status</th><th></th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.full_name}<div className="muted small">DOB {r.date_of_birth ?? '—'}</div></td>
                <td>{r.guardian_name || '—'}</td>
                <td>{r.phone || '—'}<div className="muted small">{r.email || ''}</div></td>
                <td>{r.class_level || '—'}<div className="muted small">{r.course || ''}</div></td>
                <td>{r.created_at ? new Date(r.created_at).toLocaleDateString() : '—'}</td>
                <td>
                  <select value={r.status} onChange={(e) => setStatus(r, e.target.value)}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
                <td>{isSuper && <button className="btn btn-ghost btn-sm" onClick={() => remove(r)}>Delete</button>}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7}>No applications in this view.</td></tr>}
          </tbody>
        </table>
      </div>

      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}
