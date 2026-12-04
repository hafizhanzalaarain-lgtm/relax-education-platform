import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { supabase } from '../lib/supabase.js';
import Logo from './Logo.jsx';
import { LayoutDashboard, Video, BookOpen, Award, Layers, Mic, Mail, Bell, FileQuestion } from './icons.js';

const ICON_FOR = { '': LayoutDashboard, classroom: Video, courses: BookOpen, tests: FileQuestion, certificates: Award, vocabulary: Layers, speaking: Mic, messages: Mail, notifications: Bell };

// One shared sidebar for every logged-in panel (Student, Teacher, Admin).
// Each panel passes its own menu; Messages and Notifications appear in every panel with live unread counts.
function IconFor({ to }) {
  const I = ICON_FOR[to] || LayoutDashboard;
  return <I size={18} aria-hidden="true" />;
}

export default function PanelShell({ title, items }) {
  const { session, signOut } = useAuth();
  const navigate = useNavigate();
  const [unread, setUnread] = useState({ messages: 0, notifications: 0 });

  useEffect(() => {
    if (!session) return;
    let alive = true;
    async function count() {
      const [n, m] = await Promise.all([
        supabase.from('notifications').select('id', { count: 'exact', head: true })
          .eq('user_id', session.user.id).is('read_at', null),
        supabase.from('messages').select('id', { count: 'exact', head: true })
          .eq('recipient_id', session.user.id).is('read_at', null),
      ]);
      if (alive) setUnread({ notifications: n.count ?? 0, messages: m.count ?? 0 });
    }
    count();
    const timer = setInterval(count, 30000);
    return () => { alive = false; clearInterval(timer); };
  }, [session]);

  async function handleSignOut() {
    await signOut();
    navigate('/');
  }

  const all = [
    ...items,
    { to: 'messages', label: 'Messages', icon: '✉️', badge: unread.messages },
    { to: 'notifications', label: 'Notifications', icon: '🔔', badge: unread.notifications },
  ];

  return (
    <div className="panel-shell">
      <aside className="panel-sidebar" aria-label={`${title} navigation`}>
        <div className="panel-brand">
          <Logo size={38} />
          <div>
            <div className="panel-brand-name">Let's English</div>
            <div className="panel-brand-sub">{title}</div>
          </div>
        </div>
        <nav className="panel-nav">
          {all.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === ''} className="panel-link">
              <IconFor to={item.to} />
              <span>{item.label}</span>
              {item.badge > 0 && <span className="panel-badge">{item.badge}</span>}
            </NavLink>
          ))}
        </nav>
        <button className="btn btn-ghost btn-sm panel-signout" onClick={handleSignOut}>Sign out</button>
      </aside>
      <div className="panel-main-col">
        <div className="panel-topbar">
          <div className="panel-topbar-title">{title}</div>
          <div className="admin-user">
            <span className="admin-avatar" aria-hidden="true">{(session?.user?.email || 'U').charAt(0).toUpperCase()}</span>
            <span><b>{session?.user?.user_metadata?.full_name || session?.user?.email}</b></span>
          </div>
        </div>
        <div className="panel-body">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
