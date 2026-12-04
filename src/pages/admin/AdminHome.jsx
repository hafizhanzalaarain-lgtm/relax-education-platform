import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { KpiCard, DashCard, LineChart, Donut, BarChart } from '../../components/dash/DashKit.jsx';

// Admin dashboard home, laid out like the approved admin design. Every number comes from the database.
const MONTHS = 6;

const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export default function AdminHome({ onNavigate }) {
  const { profile, session } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const now = new Date();
        const dayStart = new Date(now); dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(dayStart); dayEnd.setDate(dayEnd.getDate() + 1);
        const since = new Date(now); since.setMonth(since.getMonth() - MONTHS + 1, 1); since.setHours(0, 0, 0, 0);

        const countOf = (q) => q.then(({ count, error: e }) => { if (e) throw e; return count ?? 0; });
        const rows = (q) => q.then(({ data: d, error: e }) => { if (e) throw e; return d ?? []; });

        const [students, teachers, courses, classesToday, pendingAdmissions, pendingPayments,
          enrolments, courseRows, roleRows, upcoming, activity, notes, quizAttempts, teacherRows, quizRows, approved] = await Promise.all([
          countOf(supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student')),
          countOf(supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'teacher')),
          countOf(supabase.from('courses').select('id', { count: 'exact', head: true })),
          countOf(supabase.from('classes').select('id', { count: 'exact', head: true }).gte('starts_at', dayStart.toISOString()).lt('starts_at', dayEnd.toISOString())),
          countOf(supabase.from('admissions').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
          countOf(supabase.from('payments').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
          rows(supabase.from('course_enrollments').select('enrolled_at, course_id').gte('enrolled_at', since.toISOString())),
          rows(supabase.from('courses').select('id, title, is_published')),
          rows(supabase.from('profiles').select('role')),
          rows(supabase.from('classes').select('id, title, starts_at, duration_minutes').gte('starts_at', now.toISOString()).order('starts_at').limit(4)),
          rows(supabase.from('audit_log').select('id, action, table_name, at').order('at', { ascending: false }).limit(5)),
          rows(supabase.from('notifications').select('id, title, created_at').order('created_at', { ascending: false }).limit(5)),
          rows(supabase.from('quiz_attempts').select('auto_score, quizzes(title)').limit(500)),
          rows(supabase.from('profiles').select('id, full_name, is_active').eq('role', 'teacher').order('created_at', { ascending: false }).limit(5)),
          rows(supabase.from('quizzes').select('id, title, is_published, course_id').order('created_at', { ascending: false }).limit(5)),
          rows(supabase.from('payments').select('amount').eq('status', 'approved')),
        ]);
        if (!alive) return;

        // Enrollments per month
        const buckets = {};
        for (let i = MONTHS - 1; i >= 0; i--) {
          const d = new Date(now); d.setDate(1); d.setMonth(d.getMonth() - i);
          buckets[monthKey(d)] = { label: d.toLocaleString('en', { month: 'short' }), value: 0 };
        }
        enrolments.forEach((r) => { const k = monthKey(new Date(r.enrolled_at)); if (buckets[k]) buckets[k].value += 1; });

        // Enrollment count per course (top four)
        const perCourse = {};
        enrolments.forEach((r) => { perCourse[r.course_id] = (perCourse[r.course_id] || 0) + 1; });
        const courseTitle = Object.fromEntries(courseRows.map((c) => [c.id, c.title]));
        const topCourses = Object.entries(perCourse).sort((a, b) => b[1] - a[1]).slice(0, 4)
          .map(([id, n]) => ({ id, title: courseTitle[id] || 'Course', n }));

        // Average auto score per quiz (top five)
        const quizSum = {};
        quizAttempts.forEach((a) => {
          const t = a.quizzes?.title || 'Quiz';
          quizSum[t] = quizSum[t] || { total: 0, n: 0 };
          quizSum[t].total += Number(a.auto_score || 0); quizSum[t].n += 1;
        });
        const perf = Object.entries(quizSum).slice(0, 5).map(([label, v]) => ({ label: label.slice(0, 12), value: Math.round(v.total / v.n) }));

        const roles = roleRows.reduce((m, r) => { m[r.role] = (m[r.role] || 0) + 1; return m; }, {});
        const statusCount = courseRows.reduce((m, c) => { const k = c.is_published ? 'Published' : 'Draft'; m[k] = (m[k] || 0) + 1; return m; }, {});
        const revenue = approved.reduce((s, p) => s + Number(p.amount || 0), 0);

        setData({
          students, teachers, courses, classesToday, pendingAdmissions, pendingPayments, revenue,
          enrolmentLine: Object.values(buckets),
          topCourses, perf, upcoming, activity, notes, teacherRows, quizRows,
          courseStatus: [
            { label: 'Published', value: statusCount.Published || 0, color: '#2F6BFF' },
            { label: 'Draft', value: statusCount.Draft || 0, color: '#F5A524' },
          ],
          userRoles: [
            { label: 'Students', value: roles.student || 0, color: '#2F6BFF' },
            { label: 'Teachers', value: roles.teacher || 0, color: '#7DBE3F' },
            { label: 'Admins', value: (roles.admin || 0) + (roles.super_admin || 0), color: '#E0722B' },
          ],
        });
      } catch (e) {
        if (alive) setError(e.message);
      }
    })();
    return () => { alive = false; };
  }, []);

  if (error) return <p className="notice">{error}</p>;
  if (!data) return <p className="muted">Loading dashboard…</p>;

  const name = profile?.full_name || 'Admin';
  const maxEnrol = Math.max(1, ...data.topCourses.map((c) => c.n));

  return (
    <div className="dash">
      <div className="dash-hero">
        <div>
          <div className="dash-hello">Welcome Back, {name} 👋</div>
          <div className="muted">Let's English LMS – Admin Dashboard</div>
        </div>
      </div>

      <div className="kpi-grid">
        <KpiCard tone="blue" icon="👥" label="Total Students" value={data.students.toLocaleString()} />
        <KpiCard tone="violet" icon="🧑‍🏫" label="Total Teachers" value={data.teachers.toLocaleString()} />
        <KpiCard tone="amber" icon="📚" label="Total Courses" value={data.courses.toLocaleString()} />
        <KpiCard tone="green" icon="🎥" label="Classes Today" value={data.classesToday.toLocaleString()} />
      </div>

      <div className="dash-grid">
        <DashCard title="Enrollment Overview (last 6 months)" className="span-2">
          <LineChart points={data.enrolmentLine} />
        </DashCard>
        <DashCard title="Course Status">
          <Donut segments={data.courseStatus} centerLabel="courses" centerValue={data.courses} />
        </DashCard>
        <DashCard title="Quick Actions">
          <div className="quick-grid">
            <button className="quick" onClick={() => onNavigate?.('users')}>+ Add user</button>
            <button className="quick" onClick={() => onNavigate?.('courses')}>+ Create course</button>
            <button className="quick" onClick={() => onNavigate?.('classes')}>+ Create class</button>
            <button className="quick" onClick={() => onNavigate?.('payments')}>Review payments ({data.pendingPayments})</button>
          </div>
        </DashCard>
        <DashCard title="Recent Activity">
          <ul className="list">
            {data.activity.length === 0 && <li className="muted">No activity yet.</li>}
            {data.activity.map((a) => (
              <li key={a.id}><b>{a.action}</b> on {a.table_name} <span className="muted small">{new Date(a.at).toLocaleString()}</span></li>
            ))}
          </ul>
        </DashCard>
        <DashCard title="Upcoming Classes">
          <ul className="list">
            {data.upcoming.length === 0 && <li className="muted">No upcoming classes.</li>}
            {data.upcoming.map((c) => (
              <li key={c.id}><b>{c.title}</b> <span className="muted small">{new Date(c.starts_at).toLocaleString()}</span></li>
            ))}
          </ul>
        </DashCard>
        <DashCard title="Notifications">
          <ul className="list">
            {data.notes.length === 0 && <li className="muted">No notifications.</li>}
            {data.notes.map((n) => (
              <li key={n.id}>{n.title} <span className="muted small">{new Date(n.created_at).toLocaleString()}</span></li>
            ))}
          </ul>
        </DashCard>
        <DashCard title="Top Courses by Enrollment" className="span-2">
          <table className="table">
            <thead><tr><th>Course</th><th>Students</th><th>Share</th></tr></thead>
            <tbody>
              {data.topCourses.length === 0 && <tr><td colSpan={3} className="muted">No enrollments in the last 6 months.</td></tr>}
              {data.topCourses.map((c) => (
                <tr key={c.id}>
                  <td>{c.title}</td><td>{c.n}</td>
                  <td><div className="bar"><span style={{ width: `${(c.n / maxEnrol) * 100}%` }} /></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </DashCard>
        <DashCard title="Student Performance (avg quiz score)">
          <BarChart bars={data.perf.length ? data.perf : [{ label: 'No data', value: 0 }]} />
        </DashCard>
        <DashCard title="Teachers">
          <table className="table">
            <thead><tr><th>Teacher</th><th>Status</th></tr></thead>
            <tbody>
              {data.teacherRows.length === 0 && <tr><td colSpan={2} className="muted">No teachers yet.</td></tr>}
              {data.teacherRows.map((t) => (
                <tr key={t.id}><td>{t.full_name || 'No name'}</td><td><span className={`pill ${t.is_active ? 'ok' : 'warn'}`}>{t.is_active ? 'Active' : 'Disabled'}</span></td></tr>
              ))}
            </tbody>
          </table>
        </DashCard>
        <DashCard title="Latest Quizzes">
          <ul className="list">
            {data.quizRows.length === 0 && <li className="muted">No quizzes yet.</li>}
            {data.quizRows.map((q) => (
              <li key={q.id}>{q.title} <span className={`pill ${q.is_published ? 'ok' : ''}`}>{q.is_published ? 'Published' : 'Draft'}</span></li>
            ))}
          </ul>
        </DashCard>
        <DashCard title="Users by Role">
          <Donut segments={data.userRoles} centerLabel="users" centerValue={data.userRoles.reduce((s, r) => s + r.value, 0)} />
        </DashCard>
      </div>
    </div>
  );
}
