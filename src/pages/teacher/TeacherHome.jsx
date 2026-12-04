import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { BarChart } from '../../components/dash/DashKit.jsx';
import { BookOpen, Users, Video, ClipboardList, Bell, Mail } from '../../components/icons.js';

// Teacher home: only this teacher's batches, classes and grading. Every number is read from the database.
export default function TeacherHome() {
  const { profile, session } = useAuth();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session) return undefined;
    let alive = true;
    (async () => {
      try {
        const me = session.user.id;
        const now = new Date();
        const weekAhead = new Date(now); weekAhead.setDate(weekAhead.getDate() + 7);
        const weekBack = new Date(now); weekBack.setDate(weekBack.getDate() - 6); weekBack.setHours(0, 0, 0, 0);

        const rows = (q) => q.then(({ data, error: e }) => { if (e) throw e; return data ?? []; });
        const cnt = (q) => q.then(({ count, error: e }) => { if (e) throw e; return count ?? 0; });

        const [batches, classesWeek, classesRecent, pendingGrading, students, upcoming] = await Promise.all([
          rows(supabase.from('batches').select('id, name, status, courses(title)').eq('teacher_id', me).order('name')),
          cnt(supabase.from('classes').select('id', { count: 'exact', head: true }).eq('teacher_id', me).gte('starts_at', now.toISOString()).lt('starts_at', weekAhead.toISOString())),
          rows(supabase.from('classes').select('starts_at').eq('teacher_id', me).gte('starts_at', weekBack.toISOString())),
          cnt(supabase.from('submissions').select('id', { count: 'exact', head: true }).eq('status', 'submitted')),
          cnt(supabase.from('batch_enrollments').select('student_id', { count: 'exact', head: true })),
          rows(supabase.from('classes').select('id, title, starts_at, batch_id').eq('teacher_id', me).gte('starts_at', now.toISOString()).order('starts_at').limit(5)),
        ]);
        if (!alive) return;

        // Classes per day, last seven days
        const days = [];
        for (let i = 6; i >= 0; i--) {
          const x = new Date(now); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - i);
          days.push({ key: x.toDateString(), label: x.toLocaleString('en', { weekday: 'short' }), value: 0 });
        }
        classesRecent.forEach((c) => {
          const k = new Date(c.starts_at).toDateString();
          const day = days.find((x) => x.key === k);
          if (day) day.value += 1;
        });

        setD({ batches, classesWeek, pendingGrading, students, upcoming, days });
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
          <h2>Welcome Back, {profile?.full_name || 'Teacher'} 👋</h2>
          <div className="muted">Let's English LMS – Teacher Dashboard</div>
        </div>
      </div>

      <div className="ad-kpis">
        <div className="kpi2 kpi2-blue"><div className="kpi2-icon"><BookOpen size={24} /></div><div><div className="kpi2-label">My Batches</div><div className="kpi2-value">{d.batches.length}</div></div></div>
        <div className="kpi2 kpi2-violet"><div className="kpi2-icon"><Users size={24} /></div><div><div className="kpi2-label">Students in Batches</div><div className="kpi2-value">{d.students}</div></div></div>
        <div className="kpi2 kpi2-green"><div className="kpi2-icon"><Video size={24} /></div><div><div className="kpi2-label">Classes (next 7 days)</div><div className="kpi2-value">{d.classesWeek}</div></div></div>
        <div className="kpi2 kpi2-amber"><div className="kpi2-icon"><ClipboardList size={24} /></div><div><div className="kpi2-label">Submissions to grade</div><div className="kpi2-value">{d.pendingGrading}</div></div></div>
      </div>

      <div className="ad-row ad-row-3">
        <section className="card2 ad-span-2">
          <div className="card2-head"><h3>Classes, last 7 days</h3></div>
          <BarChart bars={d.days} />
        </section>
        <section className="card2">
          <div className="card2-head"><h3>Upcoming classes</h3></div>
          <ul className="ad-list">
            {d.upcoming.length === 0 && <li className="muted">No upcoming classes. Your admin schedules classes for your batches.</li>}
            {d.upcoming.map((c) => (
              <li key={c.id} className="ad-class">
                <span className="ad-time">{new Date(c.starts_at).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })}</span>
                <span>{c.title}</span>
                <Link to={`/live/${c.id}`} className="ad-today"><Video size={14} /> Join</Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card2">
        <div className="card2-head"><h3>My batches</h3></div>
        <table className="table">
          <thead><tr><th>Batch</th><th>Course</th><th>Status</th></tr></thead>
          <tbody>
            {d.batches.length === 0 && <tr><td colSpan={3} className="muted">No batches assigned to you yet.</td></tr>}
            {d.batches.map((b) => (
              <tr key={b.id}><td>{b.name}</td><td>{b.courses?.title}</td><td><span className="pill ok">{b.status}</span></td></tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="ad-row ad-row-3">
        <Link className="card2 ad-linkcard" to="/teacher/vocabulary"><BookOpen size={18} /> Vocabulary</Link>
        <Link className="card2 ad-linkcard" to="/teacher/messages"><Mail size={18} /> Messages</Link>
        <Link className="card2 ad-linkcard" to="/teacher/notifications"><Bell size={18} /> Notifications</Link>
      </div>
    </div>
  );
}
