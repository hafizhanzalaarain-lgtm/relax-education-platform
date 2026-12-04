import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';

const STAFF = ['super_admin', 'admin', 'teacher'];

// Messages with teachers and admins, plus announcements. Threads refresh every few seconds.
export default function Messages() {
  const { session, profile } = useAuth();
  const me = session?.user?.id;
  const isStaff = STAFF.includes(profile?.role);
  const [tab, setTab] = useState('messages');
  const [contacts, setContacts] = useState([]);
  const [otherId, setOtherId] = useState('');
  const [thread, setThread] = useState([]);
  const [body, setBody] = useState('');
  const [unread, setUnread] = useState({});
  const [notice, setNotice] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    supabase.rpc('messageable_contacts').then(({ data, error }) => {
      if (error) return setNotice(error.message);
      setContacts(data ?? []);
      if (data?.length) setOtherId((cur) => cur || data[0].id);
    });
  }, []);

  async function loadThread() {
    if (!otherId || !me) return;
    const { data, error } = await supabase.from('messages').select('*')
      .or(`and(sender_id.eq.${me},recipient_id.eq.${otherId}),and(sender_id.eq.${otherId},recipient_id.eq.${me})`)
      .order('created_at', { ascending: true }).limit(300);
    if (error) return setNotice(error.message);
    setThread(data ?? []);
    const unreadIds = (data ?? []).filter((m) => m.recipient_id === me && !m.read_at).map((m) => m.id);
    if (unreadIds.length) {
      await supabase.from('messages').update({ read_at: new Date().toISOString() }).in('id', unreadIds);
    }
  }

  async function loadUnread() {
    if (!me) return;
    const { data } = await supabase.from('messages').select('sender_id').eq('recipient_id', me).is('read_at', null);
    const counts = {};
    for (const m of data ?? []) counts[m.sender_id] = (counts[m.sender_id] || 0) + 1;
    setUnread(counts);
  }

  useEffect(() => {
    loadThread();
    loadUnread();
    const timer = setInterval(() => { loadThread(); loadUnread(); }, 5000);
    return () => clearInterval(timer);
  }, [otherId, me]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [thread.length]);

  async function send(e) {
    e.preventDefault();
    const text = body.trim();
    if (!text || !otherId) return;
    const { error } = await supabase.from('messages').insert({ sender_id: me, recipient_id: otherId, body: text });
    if (error) return setNotice(error.message);
    setBody('');
    loadThread();
  }

  const other = contacts.find((c) => c.id === otherId);

  return (
    <section className="container section">
      <div className="section-head">
        <span className="pill">Communication</span>
        <h2>Messages and announcements</h2>
      </div>

      <div className="tabs">
        <button className={`tab ${tab === 'messages' ? 'active' : ''}`} onClick={() => setTab('messages')}>Messages</button>
        <button className={`tab ${tab === 'announcements' ? 'active' : ''}`} onClick={() => setTab('announcements')}>Announcements</button>
      </div>

      {tab === 'messages' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 260px) 1fr', gap: 16 }}>
          <div className="card form-card">
            <h3>Contacts</h3>
            <ul className="list">
              {contacts.map((c) => (
                <li key={c.id}>
                  <button className={`btn btn-sm ${c.id === otherId ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setOtherId(c.id)}>
                    {c.full_name || 'Staff'} {unread[c.id] ? `(${unread[c.id]})` : ''}
                  </button>
                  <div className="muted small">{c.role.replace('_', ' ')}</div>
                </li>
              ))}
              {!contacts.length && <li>No contacts available yet.</li>}
            </ul>
          </div>

          <div className="card form-card" style={{ display: 'flex', flexDirection: 'column', minHeight: 420 }}>
            <h3>{other ? other.full_name || 'Staff' : 'Choose a contact'}</h3>
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 420 }}>
              {thread.map((m) => (
                <div key={m.id} style={{ alignSelf: m.sender_id === me ? 'flex-end' : 'flex-start', background: m.sender_id === me ? '#E9E6FB' : '#F3F1EA', borderRadius: 12, padding: '8px 12px', maxWidth: '80%' }}>
                  <div style={{ whiteSpace: 'pre-wrap' }}>{m.body}</div>
                  <div className="muted small">{new Date(m.created_at).toLocaleString()}</div>
                </div>
              ))}
              {!thread.length && <p className="muted">No messages yet.</p>}
              <div ref={endRef} />
            </div>
            <form onSubmit={send} style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a message" style={{ flex: 1 }} maxLength={4000} />
              <button className="btn btn-primary" disabled={!otherId}>Send</button>
            </form>
          </div>
        </div>
      )}

      {tab === 'announcements' && <Announcements isStaff={isStaff} />}

      {notice && <p className="notice">{notice}</p>}
    </section>
  );
}

function Announcements({ isStaff }) {
  const [items, setItems] = useState([]);
  const [courses, setCourses] = useState([]);
  const [form, setForm] = useState({ title: '', body: '', course_id: '' });
  const [notice, setNotice] = useState('');

  async function load() {
    const { data, error } = await supabase.from('announcements').select('id, title, body, course_id, created_at, courses(title)')
      .order('created_at', { ascending: false }).limit(100);
    if (error) return setNotice(error.message);
    setItems(data ?? []);
  }

  useEffect(() => {
    load();
    if (isStaff) supabase.from('courses').select('id, title').order('title').then(({ data }) => setCourses(data ?? []));
  }, [isStaff]);

  async function post(e) {
    e.preventDefault();
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase.from('announcements').insert({
      title: form.title.trim(),
      body: form.body.trim(),
      course_id: form.course_id || null,
      created_by: auth.user.id,
    });
    setNotice(error ? error.message : 'Announcement posted.');
    if (!error) setForm({ title: '', body: '', course_id: '' });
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
          <h3>Post an announcement</h3>
          <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required minLength={3} /></label>
          <label>Message<textarea rows={4} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required /></label>
          <label>Audience
            <select value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })}>
              <option value="">Everyone</option>
              {courses.map((c) => <option key={c.id} value={c.id}>Students of {c.title}</option>)}
            </select>
          </label>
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
