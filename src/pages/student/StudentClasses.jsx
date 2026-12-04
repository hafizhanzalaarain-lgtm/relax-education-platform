import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { Video, Clock } from '../../components/icons.js';

// Student live classes: upcoming classes for the batches this student belongs to. Join opens our own classroom.
export default function StudentClasses() {
  const { session } = useAuth();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session) return;
    let alive = true;
    (async () => {
      try {
        const { data: mine, error: e1 } = await supabase.from('batch_enrollments').select('batch_id').eq('student_id', session.user.id);
        if (e1) throw e1;
        const ids = (mine ?? []).map((m) => m.batch_id);
        if (!ids.length) { if (alive) setItems([]); return; }
        const { data, error: e2 } = await supabase.from('classes')
          .select('id, title, starts_at, duration_minutes, status')
          .in('batch_id', ids)
          .gte('starts_at', new Date(Date.now() - 3 * 3600 * 1000).toISOString())
          .order('starts_at');
        if (e2) throw e2;
        if (alive) setItems(data ?? []);
      } catch (err) {
        if (alive) setError(err.message);
      }
    })();
    return () => { alive = false; };
  }, [session]);

  if (error) return <p className="notice">{error}</p>;
  if (!items) return <p className="muted">Loading classes…</p>;

  return (
    <section className="section-stack">
      <h2 className="page-title">Live classes</h2>
      {items.length === 0 && <p className="muted">No upcoming classes for your batch yet.</p>}
      <ul className="ad-list">
        {items.map((c) => (
          <li key={c.id} className="ad-class">
            <span className="ad-time"><Clock size={12} /> {new Date(c.starts_at).toLocaleString('en', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
            <span>{c.title} <span className="muted small">· {c.duration_minutes || 60} min · {c.status}</span></span>
            {c.status !== 'ended' && c.status !== 'cancelled'
              ? <Link className="btn btn-primary btn-sm" to={`/live/${c.id}`}><Video size={14} /> Join</Link>
              : <span className="muted small">Ended</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
