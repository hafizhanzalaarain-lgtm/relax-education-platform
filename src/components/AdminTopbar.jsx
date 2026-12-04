import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { Menu, Search, Bell, HelpCircle, ChevronDown } from './icons.js';
import { useAuth } from '../context/AuthContext.jsx';

// Top bar for the admin panel: working search (people and courses), unread bell, and the signed-in user.
export default function AdminTopbar({ onOpenSection, onToggleNav }) {
  const { profile, role, session } = useAuth();
  const [q, setQ] = useState('');
  const [results, setResults] = useState({ people: [], courses: [] });
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!session) return;
    supabase.from('notifications').select('id', { count: 'exact', head: true })
      .eq('user_id', session.user.id).is('read_at', null)
      .then(({ count }) => setUnread(count ?? 0));
  }, [session]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults({ people: [], courses: [] }); return undefined; }
    const timer = setTimeout(async () => {
      const [people, courses] = await Promise.all([
        supabase.from('profiles').select('id, full_name, role').ilike('full_name', `%${term}%`).limit(5),
        supabase.from('courses').select('id, title').ilike('title', `%${term}%`).limit(5),
      ]);
      setResults({ people: people.data ?? [], courses: courses.data ?? [] });
    }, 250);
    return () => clearTimeout(timer);
  }, [q]);

  const hasResults = results.people.length || results.courses.length;

  return (
    <div className="admin-topbar">
      <button className="admin-menu-btn" onClick={() => onToggleNav?.()} aria-label="Open menu"><Menu size={22} /></button>
      <div className="admin-search">
        <Search size={16} className="admin-search-icon" aria-hidden="true" />
        <input
          type="search"
          placeholder="Search students, teachers, courses…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search"
        />
        {q.trim().length >= 2 && (
          <div className="admin-search-results">
            {!hasResults && <div className="muted small">No matches.</div>}
            {results.people.map((p) => (
              <button key={p.id} className="admin-search-item" onClick={() => { setQ(''); onOpenSection?.('users'); }}>
                👤 {p.full_name || 'No name'} <span className="muted small">{p.role}</span>
              </button>
            ))}
            {results.courses.map((c) => (
              <Link key={c.id} className="admin-search-item" to={`/courses/${c.id}`} onClick={() => setQ('')}>
                📚 {c.title}
              </Link>
            ))}
          </div>
        )}
      </div>
      <div className="admin-topbar-right">
        <button className="admin-bell" onClick={() => onOpenSection?.('notifications')} aria-label={`Notifications, ${unread} unread`}>
          <Bell size={20} />{unread > 0 && <span className="admin-bell-dot">{unread}</span>}
        </button>
        <button className="admin-bell" aria-label="Help"><HelpCircle size={20} /></button>
        <div className="admin-user">
          <span className="admin-avatar" aria-hidden="true">{(profile?.full_name || 'A').charAt(0).toUpperCase()}</span>
          <span>
            <b>{profile?.full_name || 'Admin'}</b>
            <small>{role === 'super_admin' ? 'Super Admin' : 'Admin'}</small>
          </span>
          <ChevronDown size={16} className="admin-chev" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
