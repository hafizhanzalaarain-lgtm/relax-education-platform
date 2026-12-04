import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';

// Notifications for the logged-in user, used inside every panel.
export default function NotificationsPage() {
  const { session } = useAuth();
  const [items, setItems] = useState([]);

  async function load() {
    const { data } = await supabase.from('notifications')
      .select('id, title, body, link, read_at, created_at')
      .eq('user_id', session.user.id)
      .order('created_at', { ascending: false })
      .limit(100);
    setItems(data ?? []);
  }

  useEffect(() => { load(); }, []);

  async function markAllRead() {
    await supabase.from('notifications').update({ read_at: new Date().toISOString() })
      .eq('user_id', session.user.id).is('read_at', null);
    load();
  }

  return (
    <section className="section-stack">
      <div className="toolbar">
        <h2>Notifications</h2>
        <button className="btn btn-ghost btn-sm" onClick={markAllRead}>Mark all read</button>
      </div>
      {items.length === 0 && <p className="muted">No notifications yet.</p>}
      {items.map((n) => (
        <div key={n.id} className={`card notif ${n.read_at ? '' : 'unread'}`}>
          <strong>{n.title}</strong>
          <div className="muted small">{new Date(n.created_at).toLocaleString()}</div>
          {n.body && <p>{n.body}</p>}
          {n.link && <Link to={n.link}>Open</Link>}
          {!n.read_at && (
            <button className="btn btn-ghost btn-sm" onClick={async () => {
              await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', n.id);
              load();
            }}>Mark read</button>
          )}
        </div>
      ))}
    </section>
  );
}
