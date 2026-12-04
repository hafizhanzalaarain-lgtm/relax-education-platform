import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';

// Who changed what, and when. Only the Super Admin can read the audit log.
export default function AuditSection() {
  const [rows, setRows] = useState([]);
  const [table, setTable] = useState('all');
  const [notice, setNotice] = useState('');

  async function load() {
    let q = supabase.from('audit_log').select('id, at, actor, action, table_name, row_id, details')
      .order('at', { ascending: false }).limit(200);
    if (table !== 'all') q = q.eq('table_name', table);
    const { data, error } = await q;
    if (error) return setNotice(error.message);
    setRows(data ?? []);
  }

  useEffect(() => { load(); }, [table]);

  return (
    <div className="section-stack">
      <div className="row-item">
        <label>Table
          <select value={table} onChange={(e) => setTable(e.target.value)}>
            <option value="all">All</option>
            <option value="profiles">Users and roles</option>
            <option value="certificates">Certificates</option>
            <option value="admissions">Admissions</option>
            <option value="courses">Courses</option>
            <option value="settings">Settings and site content</option>
          </select>
        </label>
        <button className="btn btn-ghost btn-sm" onClick={load}>Refresh</button>
      </div>

      <div className="card form-card">
        <table className="table">
          <thead><tr><th>When</th><th>Action</th><th>Table</th><th>Record</th><th>Change</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{new Date(r.at).toLocaleString()}</td>
                <td>{r.action}</td>
                <td>{r.table_name}</td>
                <td><code className="small">{String(r.row_id ?? '').slice(0, 12)}</code></td>
                <td>
                  <details>
                    <summary className="small">View</summary>
                    <pre className="small" style={{ whiteSpace: 'pre-wrap', maxWidth: 420 }}>
                      {JSON.stringify({ before: r.details?.old, after: r.details?.new }, null, 2)}
                    </pre>
                  </details>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5}>No entries yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}
