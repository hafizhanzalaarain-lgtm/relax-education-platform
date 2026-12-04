import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { BookOpen, Video, Award, Bell, Clock } from '../../components/icons.js';
import StudentBadges from './StudentBadges.jsx';

// Student home: this student's enrolled courses, upcoming classes, certificates and notifications. Real data only.
export default function StudentHome() {
  const { profile, session } = useAuth();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session) return undefined;
    let alive = true;
    (async () => {
      try {
        const me = session.user.id;
        const now = new Date().toISOString();
        const rows = (q) => q.then(({ data, error: e }) => { if (e) throw e; return data ?? []; });

        const [enrolments, certificates, notes, batchRows] = await Promise.all([
          rows(supabase.from('course_enrollments').select('course_id, courses(id, title, level)').eq('student_id', me)),
          rows(supabase.from('certificates').select('id, serial, courses(title)').eq('student_id', me).order('issued_at', { ascending: false }).limit(5)),
          rows(supabase.from('notifications').select('id, title, created_at, read_at').eq('user_id', me).order('created_at', { ascending: false }).limit(5)),
          rows(supabase.from('batch_enrollments').select('batch_id').eq('student_id', me)),
        ]);
        if (!alive) return;

        const batchIds = batchRows.map((b) => b.batch_id);
        const upcoming = batchIds.length
          ? await rows(supabase.from('classes').select('id, title, starts_at').in('batch_id', batchIds).gte('starts_at', now).order('starts_at').limit(5))
          : [];
        if (!alive) return;

        setD({
          courses: enrolments.map((e) => e.courses).filter(Boolean),
          certificates,
          notes,
          upcoming,
          unread: notes.filter((n) => !n.read_at).length,
        });
      } catch (e) {
        if (alive) setError(e.message);
      }
    })();
    return () => { alive = false; };
  }, [session]);

  if (error) return <p className="notice">{error}</p>;
  if (!d) return <p className="muted">Loading your dashboard…</p>;

  return (
    <div className="ad">
      <div className="ad-welcome">
        <div>
          <h2>Welcome back, {profile?.full_name || 'Student'} 👋</h2>
          <div className="muted">Let's English LMS – Student Dashboard</div>
        </div>
      </div>

      <div className="ad-kpis">
        <div className="kpi2 kpi2-blue"><div className="kpi2-icon"><BookOpen size={24} /></div><div><div className="kpi2-label">My courses</div><div className="kpi2-value">{d.courses.length}</div></div></div>
        <div className="kpi2 kpi2-green"><div className="kpi2-icon"><Video size={24} /></div><div><div className="kpi2-label">Upcoming classes</div><div className="kpi2-value">{d.upcoming.length}</div></div></div>
        <div className="kpi2 kpi2-amber"><div className="kpi2-icon"><Award size={24} /></div><div><div className="kpi2-label">Certificates</div><div className="kpi2-value">{d.certificates.length}</div></div></div>
        <div className="kpi2 kpi2-violet"><div className="kpi2-icon"><Bell size={24} /></div><div><div className="kpi2-label">Unread notifications</div><div className="kpi2-value">{d.unread}</div></div></div>
      </div>

      <div className="ad-row ad-row-3">
        <section className="card2 ad-span-2">
          <div className="card2-head"><h3>My courses</h3></div>
          {d.courses.length === 0 && <p className="muted">You are not enrolled in any course yet. <Link to="/student/courses">Browse courses</Link>.</p>}
          <ul className="ad-list">
            {d.courses.map((c) => (
              <li key={c.id} className="ad-class">
                <span><BookOpen size={16} /> {c.title}</span>
                <span className="muted small">{c.level || 'General'}</span>
                <Link to={`/courses/${c.id}`} className="ad-today">Open</Link>
              </li>
            ))}
          </ul>
        </section>
        <section className="card2">
          <div className="card2-head"><h3>Upcoming classes</h3></div>
          <ul className="ad-list">
            {d.upcoming.length === 0 && <li className="muted">No upcoming classes.</li>}
            {d.upcoming.map((c) => (
              <li key={c.id} className="ad-class">
                <span className="ad-time"><Clock size={12} /> {new Date(c.starts_at).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })}</span>
                <span>{c.title}</span>
                <Link to={`/live/${c.id}`} className="ad-today"><Video size={14} /> Join</Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="ad-row ad-row-2">
        <section className="card2">
          <div className="card2-head"><h3>Recent notifications</h3><Link to="/student/notifications">View all</Link></div>
          <ul className="ad-list">
            {d.notes.length === 0 && <li className="muted">No notifications yet.</li>}
            {d.notes.map((n) => (
              <li key={n.id}>{!n.read_at && <span className="ad-dot">●</span>} {n.title} <span className="muted small">{new Date(n.created_at).toLocaleString()}</span></li>
            ))}
          </ul>
        </section>
        <section className="card2">
          <div className="card2-head"><h3>My certificates</h3></div>
          <ul className="ad-list">
            {d.certificates.length === 0 && <li className="muted">No certificates yet.</li>}
            {d.certificates.map((c) => (
              <li key={c.id}>{c.courses?.title} <Link to={`/certificate/${c.serial}`} className="ad-today">Open</Link></li>
            ))}
          </ul>
        </section>
      </div>
      <div className="ad-row ad-row-2">
        <StudentBadges />
      </div>
    </div>
  );
}
