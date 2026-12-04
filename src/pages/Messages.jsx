import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';
import ChatPanel from '../components/chat/ChatPanel.jsx';

// Messages live inside each panel. The public /messages address sends people to their own panel.
export function MessagesRedirect() {
  const { profile, session, loading } = useAuth();
  if (loading) return <p className="muted">Loading…</p>;
  if (!session) return <Navigate to="/login" replace />;
  const base = ['super_admin', 'admin'].includes(profile?.role) ? '/admin' : profile?.role === 'teacher' ? '/teacher' : '/student';
  return <Navigate to={`${base}/messages`} replace />;
}

// Messages page used in the panels. Announcements sit in a tab beside chat.
export default function Messages() {
  const { profile } = useAuth();
  const isStaff = ['super_admin', 'admin', 'teacher'].includes(profile?.role);
  const [tab, setTab] = useState('messages');
  return (
    <section className="section-stack">
      <div className="tabs">
        <button className={`tab ${tab === 'messages' ? 'active' : ''}`} onClick={() => setTab('messages')}>Messages</button>
        <button className={`tab ${tab === 'announcements' ? 'active' : ''}`} onClick={() => setTab('announcements')}>Announcements</button>
      </div>
      {tab === 'messages' && <ChatPanel />}
      {tab === 'announcements' && <Announcements isStaff={isStaff} />}
    </section>
  );
}

function Announcements({ isStaff }) {
  const [items, setItems] = useState([]);
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ title: '', body: '' });

  async function load() {
    const { data, error } = await supabase.from('announcements').select('id, title, body, course_id, created_at, courses(title)')
      .order('created_at', { ascending: false }).limit(100);
    if (error) return setNotice(error.message);
    setItems(data ?? []);
  }

  useEffect(() => { load(); }, []);

  async function post(e) {
    e.preventDefault();
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase.from('announcements').insert({ title: form.title.trim(), body: form.body.trim(), created_by: auth.user.id });
    setNotice(error ? error.message : 'Announcement posted.');
    if (!error) setForm({ title: '', body: '' });
    load();
  }

  async function remove(id) {
    if (!window.confirm('Delete this announcement?')) return;
    const { error } = await supabase.from('announcements').delete().eq('id', id);
    setNotice(error ? error.message : 'Deleted.');
    load();
  }

  return (
    <div className="section-stack">
      {isStaff && (
        <form className="card form-card form" onSubmit={post}>
          <h3>Post an announcement to everyone</h3>
          <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required minLength={3} /></label>
          <label>Message<textarea rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required /></label>
          <div className="form-actions"><button className="btn btn-primary">Post</button></div>
        </form>
      )}
      <div className="card form-card">
        <ul className="list">
          {items.map((a) => (
            <li key={a.id} style={{ marginBottom: 12 }}>
              <strong>{a.title}</strong>
              <span className="muted small"> · {a.courses?.title || 'Everyone'} · {new Date(a.created_at).toLocaleDateString()}</span>
              <div style={{ whiteSpace: 'pre-wrap' }}>{a.body}</div>
              {isStaff && <button className="btn btn-ghost btn-sm" onClick={() => remove(a.id)}>Delete</button>}
            </li>
          ))}
          {!items.length && <li>No announcements yet.</li>}
        </ul>
      </div>
      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}
