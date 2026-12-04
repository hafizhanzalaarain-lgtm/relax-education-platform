import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';

// Enquiries sent from the public Contact page.
export default function EnquiriesSection() {
  const [items, setItems] = useState([]);
  const [notice, setNotice] = useState('');

  async function load() {
    const { data, error } = await supabase.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(300);
    if (error) return setNotice(error.message);
    setItems(data ?? []);
  }

  useEffect(() => { load(); }, []);

  async function toggle(m) {
    const { error } = await supabase.from('contact_messages').update({ handled: !m.handled }).eq('id', m.id);
    setNotice(error ? error.message : (m.handled ? 'Marked as open.' : 'Marked as handled.'));
    load();
  }

  async function remove(m) {
    if (!window.confirm('Delete this enquiry?')) return;
    const { error } = await supabase.from('contact_messages').delete().eq('id', m.id);
    setNotice(error ? error.message : 'Deleted.');
    load();
  }

  return (
    <section className="section-stack">
      <div className="card2">
        <ul className="list">
          {items.map((m) => (
            <li key={m.id} className="enquiry-row" style={{ opacity: m.handled ? 0.6 : 1 }}>
              <div>
                <strong>{m.name}</strong>
                <span className="muted small"> · {m.email || 'no email'} · {m.phone || 'no phone'} · {new Date(m.created_at).toLocaleString()}</span>
                <div style={{ whiteSpace: 'pre-wrap' }}>{m.message}</div>
              </div>
              <div className="row-actions">
                <button className="btn btn-ghost btn-sm" onClick={() => toggle(m)}>{m.handled ? 'Reopen' : 'Mark handled'}</button>
                <button className="btn btn-ghost btn-sm" onClick={() => remove(m)}>Delete</button>
              </div>
            </li>
          ))}
          {!items.length && <li className="muted">No enquiries yet.</li>}
        </ul>
      </div>
      {notice && <p className="notice">{notice}</p>}
    </section>
  );
}
