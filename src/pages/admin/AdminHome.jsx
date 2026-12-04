import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { LineChart, Donut, BarChart } from '../../components/dash/DashKit.jsx';
import { Users, UserPlus, BookOpen, Video, CreditCard, Clock, Calendar, Bell, Eye, Pencil, Plus } from '../../components/icons.js';

// Admin dashboard, laid out like the approved design. Numbers come from the database only.
const MONTHS = 6;
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const pct = (now, before) => {
  if (!before) return now ? '+100%' : '0%';
  const v = Math.round(((now - before) / before) * 100);
  return `${v >= 0 ? '+' : ''}${v}%`;
};

function Kpi({ tone, icon, label, value, trend }) {
  return (
    <div className={`kpi2 kpi2-${tone}`}>
      <div className="kpi2-icon">{icon}</div>
      <div className="kpi2-body">
        <div className="kpi2-label">{label}</div>
        <div className="kpi2-value">{value}</div>
      </div>
      {trend && <div className={`kpi2-trend ${trend.startsWith('-') ? 'down' : 'up'}`}>▲ {trend.replace('-', '')}</div>}
    </div>
  );
}

function Card({ title, action, className = '', children }) {
  return (
    <section className={`card2 ${className}`}>
      <div className="card2-head">
        <h3>{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function AdminHome({ onNavigate }) {
  const { profile } = useAuth();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [enrolView, setEnrolView] = useState('students');
  const [teacherQ, setTeacherQ] = useState('');
  const [quizTab, setQuizTab] = useState('quizzes');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const now = new Date();
        const start30 = new Date(now); start30.setDate(start30.getDate() - 30);
        const start60 = new Date(now); start60.setDate(start60.getDate() - 60);
        const dayStart = new Date(now); dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(dayStart); dayEnd.setDate(dayEnd.getDate() + 1);
        const since = new Date(now); since.setMonth(since.getMonth() - MONTHS + 1, 1); since.setHours(0, 0, 0, 0);

        const cnt = (q) => q.then(({ count, error: e }) => { if (e) throw e; return count ?? 0; });
        const rows = (q) => q.then(({ data, error: e }) => { if (e) throw e; return data ?? []; });

        const [students, teachers, courses, classesToday, classesNow, classesPrev,
          studentsNow, studentsPrev, enrolRows, courseRows, teacherRows, upcoming, activity,
          notes, attempts, quizzes, banks, pendingPay, pendingAdm] = await Promise.all([
          cnt(supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student')),
          cnt(supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'teacher')),
          cnt(supabase.from('courses').select('id', { count: 'exact', head: true })),
          cnt(supabase.from('classes').select('id', { count: 'exact', head: true }).gte('starts_at', dayStart.toISOString()).lt('starts_at', dayEnd.toISOString())),
          cnt(supabase.from('classes').select('id', { count: 'exact', head: true }).gte('starts_at', start30.toISOString())),
          cnt(supabase.from('classes').select('id', { count: 'exact', head: true }).gte('starts_at', start60.toISOString()).lt('starts_at', start30.toISOString())),
          cnt(supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student').gte('created_at', start30.toISOString())),
          cnt(supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student').gte('created_at', start60.toISOString()).lt('created_at', start30.toISOString())),
          rows(supabase.from('course_enrollments').select('enrolled_at, course_id, student_id').gte('enrolled_at', since.toISOString())),
          rows(supabase.from('courses').select('id, title, is_published')),
          rows(supabase.from('profiles').select('id, full_name, is_active').eq('role', 'teacher').order('created_at', { ascending: false }).limit(50)),
          rows(supabase.from('classes').select('id, title, starts_at').gte('starts_at', now.toISOString()).order('starts_at').limit(4)),
          rows(supabase.from('audit_log').select('id, action, table_name, at').order('at', { ascending: false }).limit(5)),
          rows(supabase.from('notifications').select('id, title, created_at').order('created_at', { ascending: false }).limit(5)),
          rows(supabase.from('quiz_attempts').select('auto_score, quizzes(title)').limit(500)),
          rows(supabase.from('quizzes').select('id, title, is_published').order('created_at', { ascending: false }).limit(6)),
          rows(supabase.from('question_banks').select('id, name').order('created_at', { ascending: false }).limit(6)),
          cnt(supabase.from('payments').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
          cnt(supabase.from('admissions').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
        ]);
        if (!alive) return;

        const buckets = {};
        const teachBuckets = {};
        for (let i = MONTHS - 1; i >= 0; i--) {
          const m = new Date(now); m.setDate(1); m.setMonth(m.getMonth() - i);
          const label = m.toLocaleString('en', { month: 'short' });
          buckets[monthKey(m)] = { label, value: 0 };
          teachBuckets[monthKey(m)] = { label, value: 0 };
        }
        enrolRows.forEach((r) => { const k = monthKey(new Date(r.enrolled_at)); if (buckets[k]) buckets[k].value += 1; });

        const perCourse = {};
        enrolRows.forEach((r) => { perCourse[r.course_id] = (perCourse[r.course_id] || 0) + 1; });
        const titles = Object.fromEntries(courseRows.map((c) => [c.id, c.title]));
        const topCourses = Object.entries(perCourse).sort((a, b) => b[1] - a[1]).slice(0, 4)
          .map(([id, n]) => ({ id, title: titles[id] || 'Course', n }));
        const maxN = Math.max(1, ...topCourses.map((c) => c.n));

        const quizSum = {};
        attempts.forEach((a) => {
          const t = a.quizzes?.title || 'Quiz';
          quizSum[t] = quizSum[t] || { total: 0, n: 0 };
          quizSum[t].total += Number(a.auto_score || 0); quizSum[t].n += 1;
        });
        const perf = Object.entries(quizSum).slice(0, 6).map(([label, v]) => ({ label: label.slice(0, 10), value: Math.round(v.total / v.n) }));

        const published = courseRows.filter((c) => c.is_published).length;
        const drafts = courseRows.length - published;

        setD({
          students, teachers, courses, classesToday,
          studentTrend: pct(studentsNow, studentsPrev),
          classTrend: pct(classesNow, classesPrev),
          enrolLine: Object.values(buckets),
          teachLine: Object.values(teachBuckets),
          courseStatus: [
            { label: 'Published', value: published, color: '#2F6BFF' },
            { label: 'Draft', value: drafts, color: '#F5A524' },
          ],
          topCourses, maxN, perf, upcoming, activity, notes, teacherRows, quizzes, banks,
          pendingPay, pendingAdm, enrolCount: enrolRows.length,
          uniqueLearners: new Set(enrolRows.map((r) => r.student_id)).size,
        });
      } catch (e) {
        if (alive) setError(e.message);
      }
    })();
    return () => { alive = false; };
  }, []);

  const visibleTeachers = useMemo(() => {
    if (!d) return [];
    const q = teacherQ.trim().toLowerCase();
    return d.teacherRows.filter((t) => !q || (t.full_name || '').toLowerCase().includes(q));
  }, [d, teacherQ]);

  if (error) return <p className="notice">{error}</p>;
  if (!d) return <p className="muted">Loading dashboard…</p>;

  const name = profile?.full_name || 'Admin';

  return (
    <div className="ad">
      <div className="ad-welcome">
        <div>
          <h2>Welcome Back, {name} 👋</h2>
          <div className="muted">Let's English LMS – Admin Dashboard</div>
        </div>
        <span className="ad-range">Last 30 Days ▾</span>
      </div>

      <div className="ad-kpis">
        <Kpi tone="blue" icon={<Users size={24} />} label="Total Students" value={d.students.toLocaleString()} trend={d.studentTrend} />
        <Kpi tone="violet" icon={<UserPlus size={24} />} label="Total Teachers" value={d.teachers.toLocaleString()} />
        <Kpi tone="amber" icon={<BookOpen size={24} />} label="Total Courses" value={d.courses.toLocaleString()} />
        <Kpi tone="green" icon={<Calendar size={24} />} label="Classes Today" value={d.classesToday.toLocaleString()} trend={d.classTrend} />
      </div>

      <div className="ad-row ad-row-3">
        <Card title="Enrollment Overview" className="ad-span-2"
          action={
            <select className="ad-select" value={enrolView} onChange={(e) => setEnrolView(e.target.value)} aria-label="Series">
              <option value="students">Students</option>
              <option value="teachers">Teachers</option>
            </select>
          }>
          <LineChart points={enrolView === 'students' ? d.enrolLine : d.teachLine} />
        </Card>
        <Card title="Course Progress"
          action={<span className="muted small">{d.courses} courses</span>}>
          <Donut segments={d.courseStatus} centerLabel="Overall" centerValue={d.courses ? `${Math.round((d.courseStatus[0].value / d.courses) * 100)}%` : '0%'} />
          <p className="muted small">Lesson completion is not tracked yet, so this shows published versus draft courses.</p>
        </Card>
      </div>

      <div className="ad-row ad-row-3">
        <Card title="Recent Activities" action={<Link to="#" onClick={(e) => { e.preventDefault(); onNavigate?.('security'); }}>View All</Link>}>
          <ul className="ad-list">
            {d.activity.length === 0 && <li className="muted">No activity yet.</li>}
            {d.activity.map((a) => (
              <li key={a.id}><span className="ad-dot">●</span> <b>{a.action}</b> on {a.table_name} <span className="muted small">{new Date(a.at).toLocaleString()}</span></li>
            ))}
          </ul>
        </Card>
        <Card title="Upcoming Classes" action={<a href="#" onClick={(e) => { e.preventDefault(); onNavigate?.('classes'); }}>View All</a>}>
          <ul className="ad-list">
            {d.upcoming.length === 0 && <li className="muted">No upcoming classes.</li>}
            {d.upcoming.map((c) => (
              <li key={c.id} className="ad-class">
                <span className="ad-time">{new Date(c.starts_at).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })}</span>
                <span>{c.title}</span>
                <span className="ad-today"><Video size={14} /> Today</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Notifications" action={<a href="#" onClick={(e) => { e.preventDefault(); onNavigate?.('notifications'); }}>View All</a>}>
          <ul className="ad-list">
            {d.notes.length === 0 && <li className="muted">No notifications.</li>}
            {d.notes.map((n) => (
              <li key={n.id}><Bell size={14} /> {n.title} <span className="muted small">{new Date(n.created_at).toLocaleString()}</span></li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="ad-row ad-row-3">
        <Card title="Quick Actions">
          <div className="ad-quick">
            <button onClick={() => onNavigate?.('users')}><Plus size={16} /> Add New Student</button>
            <button onClick={() => onNavigate?.('users')}><UserPlus size={16} /> Add New Teacher</button>
            <button onClick={() => onNavigate?.('courses')}><BookOpen size={16} /> Create Course</button>
            <button onClick={() => onNavigate?.('classes')}><Video size={16} /> Create Class</button>
          </div>
          <p className="muted small">Pending payments: {d.pendingPay} · Pending admissions: {d.pendingAdm}</p>
        </Card>
        <Card title="Top Courses by Enrollment" className="ad-span-2"
          action={<a href="#" onClick={(e) => { e.preventDefault(); onNavigate?.('courses'); }}>View All</a>}>
          <table className="table">
            <thead><tr><th>Course</th><th>Students</th><th>Progress</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {d.topCourses.length === 0 && <tr><td colSpan={5} className="muted">No enrollments in the last 6 months.</td></tr>}
              {d.topCourses.map((c) => (
                <tr key={c.id}>
                  <td>{c.title}</td>
                  <td>{c.n}</td>
                  <td><div className="bar"><span style={{ width: `${(c.n / d.maxN) * 100}%` }} /></div></td>
                  <td><span className="pill ok">Active</span></td>
                  <td><Link to={`/courses/${c.id}`}>View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <div className="ad-row ad-row-2">
        <Card title="Teachers Management"
          action={<button className="ad-add" onClick={() => onNavigate?.('users')}>＋ Add Teacher</button>}>
          <input className="ad-search" placeholder="Search teachers…" value={teacherQ} onChange={(e) => setTeacherQ(e.target.value)} aria-label="Search teachers" />
          <table className="table">
            <thead><tr><th>Teacher</th><th>Status</th><th>Batches</th></tr></thead>
            <tbody>
              {visibleTeachers.length === 0 && <tr><td colSpan={3} className="muted">No teachers found.</td></tr>}
              {visibleTeachers.map((t) => (
                <tr key={t.id}>
                  <td>{t.full_name || 'No name'}</td>
                  <td><span className={`pill ${t.is_active ? 'ok' : 'warn'}`}>{t.is_active ? 'Active' : 'Disabled'}</span></td>
                  <td><Link to="#" onClick={(e) => { e.preventDefault(); onNavigate?.('courses'); }}>Manage</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="Quizzes / Tests"
          action={<button className="ad-add" onClick={() => onNavigate?.('assessments')}>＋ Create Quiz</button>}>
          <div className="ad-tabs">
            <button className={quizTab === 'quizzes' ? 'on' : ''} onClick={() => setQuizTab('quizzes')}>Quizzes</button>
            <button className={quizTab === 'bank' ? 'on' : ''} onClick={() => setQuizTab('bank')}>Question Bank</button>
          </div>
          {quizTab === 'quizzes' ? (
            <table className="table">
              <thead><tr><th>Title</th><th>Status</th></tr></thead>
              <tbody>
                {d.quizzes.length === 0 && <tr><td colSpan={2} className="muted">No quizzes yet.</td></tr>}
                {d.quizzes.map((q) => (
                  <tr key={q.id}><td>{q.title}</td><td><span className={`pill ${q.is_published ? 'ok' : ''}`}>{q.is_published ? 'Published' : 'Draft'}</span></td></tr>
                ))}
              </tbody>
            </table>
          ) : (
            <ul className="ad-list">
              {d.banks.length === 0 && <li className="muted">No question banks yet.</li>}
              {d.banks.map((b) => <li key={b.id}>{b.name}</li>)}
            </ul>
          )}
        </Card>
      </div>

      <div className="ad-row ad-row-3">
        <Card title="Student Performance (average quiz score)" className="ad-span-2">
          <BarChart bars={d.perf.length ? d.perf : [{ label: 'No data', value: 0 }]} />
        </Card>
        <Card title="Students and Learners">
          <div className="ad-stat"><span>Enrollments (6 months)</span><b>{d.enrolCount}</b></div>
          <div className="ad-stat"><span>Unique learners</span><b>{d.uniqueLearners}</b></div>
          <div className="ad-stat"><span>Students (all)</span><b>{d.students}</b></div>
        </Card>
      </div>
    </div>
  );
}
