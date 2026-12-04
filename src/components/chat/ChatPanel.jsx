import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { uploadFile } from '../../lib/storage.js';

const MAX_BYTES = 25 * 1024 * 1024;
const ROLE_LABEL = { super_admin: 'Super admin', admin: 'Admin', teacher: 'Teacher', student: 'Student' };

// Panel chat. Who can be messaged is decided by the database (can_message), not by this screen.
// Shows text, images, files, call invitations, and read receipts (blue double tick when read).
export default function ChatPanel() {
  const { session } = useAuth();
  const me = session?.user?.id;
  const navigate = useNavigate();
  const [contacts, setContacts] = useState([]);
  const [search, setSearch] = useState('');
  const [otherId, setOtherId] = useState('');
  const [thread, setThread] = useState([]);
  const [body, setBody] = useState('');
  const [unread, setUnread] = useState({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [myUsername, setMyUsername] = useState('');
  const [handle, setHandle] = useState('');
  const fileRef = useRef(null);
  const endRef = useRef(null);

  const other = contacts.find((c) => c.id === otherId);
  const filtered = useMemo(
    () => contacts.filter((c) => ((c.full_name || '') + ' ' + (c.username || '')).toLowerCase().includes(search.trim().toLowerCase())),
    [contacts, search],
  );

  async function loadContacts() {
    const { data, error } = await supabase.rpc('messageable_contacts');
    if (error) return setNotice(error.message);
    setContacts(data ?? []);
    setOtherId((cur) => cur || data?.[0]?.id || '');
  }

  async function loadUnread() {
    if (!me) return;
    const { data } = await supabase.from('messages').select('sender_id').eq('recipient_id', me).is('read_at', null);
    const counts = {};
    for (const m of data ?? []) counts[m.sender_id] = (counts[m.sender_id] || 0) + 1;
    setUnread(counts);
  }

  async function loadThread() {
    if (!otherId || !me) return;
    const { data, error } = await supabase.from('messages').select('*')
      .or(`and(sender_id.eq.${me},recipient_id.eq.${otherId}),and(sender_id.eq.${otherId},recipient_id.eq.${me})`)
      .order('created_at', { ascending: true }).limit(500);
    if (error) return setNotice(error.message);
    setThread(data ?? []);
    const unreadIds = (data ?? []).filter((m) => m.recipient_id === me && !m.read_at).map((m) => m.id);
    if (unreadIds.length) {
      await supabase.from('messages').update({ read_at: new Date().toISOString() }).in('id', unreadIds);
      loadUnread();
    }
  }

  useEffect(() => { loadContacts(); loadUnread(); }, [me]);

  useEffect(() => {
    if (!me) return;
    supabase.from('profiles').select('username').eq('id', me).maybeSingle().then(({ data }) => setMyUsername(data?.username || ''));
  }, [me]);

  // Add a person by @username. Phone numbers are never shown or used here.
  async function addByUsername(e) {
    e.preventDefault();
    const name = handle.trim().replace(/^@/, '');
    if (!name) return;
    const { data: found, error: findErr } = await supabase.rpc('find_user', { p_username: name });
    if (findErr) return setNotice(findErr.message);
    const person = found?.[0];
    if (!person) return setNotice(`No active user with username @${name}.`);
    const { error } = await supabase.rpc('add_contact', { p_username: name });
    if (error) return setNotice(error.message);
    setHandle('');
    setNotice('');
    await loadContacts();
    setOtherId(person.id);
  }

  async function saveUsername(e) {
    e.preventDefault();
    const { data, error } = await supabase.rpc('set_my_username', { p_username: myUsername.trim() });
    if (error) return setNotice(error.message);
    setMyUsername(data);
    setNotice('Username saved.');
  }

  useEffect(() => {
    loadThread();
    const timer = setInterval(() => { loadThread(); loadUnread(); }, 5000);
    // Realtime: refresh as soon as a message row changes for this user.
    const channel = supabase.channel(`chat:${me}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => { loadThread(); loadUnread(); })
      .subscribe();
    return () => { clearInterval(timer); supabase.removeChannel(channel); };
  }, [otherId, me]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [thread.length]);

  async function sendText(e) {
    e?.preventDefault();
    const text = body.trim();
    if (!text || !otherId) return;
    setBody('');
    const { error } = await supabase.from('messages').insert({ sender_id: me, recipient_id: otherId, kind: 'text', body: text });
    if (error) { setBody(text); return setNotice(error.message); }
    loadThread();
  }

  async function sendFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !otherId) return;
    if (file.size > MAX_BYTES) return setNotice('File is larger than 25 MB.');
    setBusy(true);
    try {
      const path = await uploadFile('chat', me, file);
      const kind = file.type.startsWith('image/') ? 'image' : 'file';
      const { error } = await supabase.from('messages').insert({
        sender_id: me, recipient_id: otherId, kind, body: '',
        attachment_path: path, attachment_name: file.name, attachment_mime: file.type, attachment_size: file.size,
      });
      if (error) throw error;
      setNotice('');
      loadThread();
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function startCall() {
    if (!otherId) return;
    setBusy(true);
    const { data, error } = await supabase.rpc('start_call', { p_recipient: otherId });
    setBusy(false);
    if (error) return setNotice(error.message);
    navigate(`/live/${data}`);
  }

  return (
    <div className="chat-wrap card2">
      <aside className="chat-contacts">
        <form className="chat-handle" onSubmit={saveUsername}>
          <small className="muted">My username</small>
          <div className="chat-handle-row">
            <span>@</span>
            <input value={myUsername} onChange={(e) => setMyUsername(e.target.value.toLowerCase())} maxLength={30} placeholder="your_name" />
            <button className="btn btn-ghost btn-sm">Save</button>
          </div>
        </form>
        <form className="chat-handle" onSubmit={addByUsername}>
          <small className="muted">Add a contact by @username</small>
          <div className="chat-handle-row">
            <span>@</span>
            <input value={handle} onChange={(e) => setHandle(e.target.value)} maxLength={31} placeholder="username" />
            <button className="btn btn-primary btn-sm">Add</button>
          </div>
        </form>
        <input className="chat-search" placeholder="Search contacts" value={search} onChange={(e) => setSearch(e.target.value)} />
        <ul className="chat-list">
          {filtered.map((c) => (
            <li key={c.id}>
              <button className={`chat-contact ${c.id === otherId ? 'active' : ''}`} onClick={() => setOtherId(c.id)}>
                <span className="chat-avatar">{(c.full_name || '?').slice(0, 1).toUpperCase()}</span>
                <span className="chat-contact-text">
                  <strong>{c.full_name || 'Member'}</strong>
                  <small className="muted">@{c.username} · {ROLE_LABEL[c.role] || c.role}</small>
                </span>
                {unread[c.id] ? <span className="chat-badge">{unread[c.id]}</span> : null}
              </button>
            </li>
          ))}
          {!filtered.length && <li className="muted small" style={{ padding: 12 }}>No contacts yet. Add someone by @username above.</li>}
        </ul>
      </aside>

      <section className="chat-main">
        <header className="chat-head">
          <div>
            <strong>{other ? other.full_name || 'Member' : 'Choose a person'}</strong>
            {other && <div className="muted small">@{other.username} · {ROLE_LABEL[other.role] || other.role}</div>}
          </div>
          {other && (
            <button className="btn btn-ghost btn-sm" onClick={startCall} disabled={busy} title="Start a voice or video call">
              📞 Call
            </button>
          )}
        </header>

        <div className="chat-thread">
          {thread.map((m) => <Bubble key={m.id} m={m} mine={m.sender_id === me} />)}
          {!thread.length && otherId && <p className="muted small">No messages yet. Say hello.</p>}
          <div ref={endRef} />
        </div>

        {notice && <p className="notice">{notice}</p>}

        <form className="chat-compose" onSubmit={sendText}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()} disabled={!otherId || busy} title="Send a picture or file">📎</button>
          <input ref={fileRef} type="file" hidden accept="image/*,application/pdf,.doc,.docx,audio/*,video/mp4,video/webm" onChange={sendFile} />
          <input className="chat-input" value={body} onChange={(e) => setBody(e.target.value)} placeholder={otherId ? 'Write a message' : 'Choose a person first'} maxLength={4000} disabled={!otherId} />
          <button className="btn btn-primary btn-sm" disabled={!otherId || !body.trim()}>Send</button>
        </form>
      </section>
    </div>
  );
}

function Bubble({ m, mine }) {
  const time = new Date(m.created_at).toLocaleString([], { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' });
  return (
    <div className={`chat-row ${mine ? 'mine' : ''}`}>
      <div className="chat-bubble">
        {m.kind === 'call' ? (
          <div className="chat-call">
            <span>📞 {mine ? 'You started a call' : 'Incoming call invitation'}</span>
            {m.call_class_id && <a className="btn btn-primary btn-sm" href={`/live/${m.call_class_id}`}>Join call</a>}
          </div>
        ) : m.kind === 'image' ? (
          <AttachmentImage path={m.attachment_path} name={m.attachment_name} />
        ) : m.kind === 'file' ? (
          <AttachmentFile path={m.attachment_path} name={m.attachment_name} size={m.attachment_size} />
        ) : null}
        {m.body && <div className="chat-text">{m.body}</div>}
        <div className="chat-meta">
          <span>{time}</span>
          {mine && <span className={`chat-tick ${m.read_at ? 'read' : ''}`} title={m.read_at ? 'Read' : 'Sent'}>{m.read_at ? '✓✓' : '✓'}</span>}
        </div>
      </div>
    </div>
  );
}

// Fetch a short-lived link for a private chat file (only participants can read it).
function useSignedUrl(path) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let alive = true;
    if (path) supabase.storage.from('chat').createSignedUrl(path, 600).then(({ data }) => { if (alive && data) setUrl(data.signedUrl); });
    return () => { alive = false; };
  }, [path]);
  return url;
}

function AttachmentImage({ path, name }) {
  const url = useSignedUrl(path);
  if (!url) return <div className="muted small">Loading picture…</div>;
  return <a href={url} target="_blank" rel="noopener noreferrer"><img className="chat-image" src={url} alt={name || 'Picture'} /></a>;
}

function AttachmentFile({ path, name, size }) {
  const url = useSignedUrl(path);
  return (
    <a className="chat-file" href={url || '#'} target="_blank" rel="noopener noreferrer">
      📄 {name || 'File'} <small className="muted">{size ? `${Math.round(size / 1024)} KB` : ''}</small>
    </a>
  );
}
