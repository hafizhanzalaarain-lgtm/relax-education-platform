import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { openFile } from '../../lib/storage.js';

// Materials the student can see: whole-course, their batch, and files sent to them personally.
// Row visibility is enforced by the database; this page just lists what it returns.
export default function StudentMaterials() {
  const [items, setItems] = useState(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    supabase.from('materials').select('id, title, kind, file_url, audience, courses(title)').order('created_at', { ascending: false })
      .then(({ data, error }) => { if (error) setNotice(error.message); else setItems(data ?? []); });
  }, []);

  async function open(m) {
    try { await openFile('materials', m.file_url); } catch (err) { setNotice(err.message); }
  }

  if (!items) return <p className="muted">Loading materials…</p>;

  return (
    <section className="section-stack">
      <h2 className="page-title">Materials</h2>
      {items.length === 0 && <p className="muted">No materials yet. Your teacher will add them here.</p>}
      <div className="ad-row ad-row-3">
        {items.map((m) => (
          <div key={m.id} className="card2">
            <div className="cert-title">{m.title}</div>
            <div className="muted small">{m.courses?.title} · {m.kind} · {m.audience === 'student' ? 'Sent to you' : m.audience === 'batch' ? 'For your batch' : 'Whole course'}</div>
            <div className="row-actions"><button className="btn btn-primary btn-sm" onClick={() => open(m)}>Open</button></div>
          </div>
        ))}
      </div>
      {notice && <p className="notice">{notice}</p>}
    </section>
  );
}
