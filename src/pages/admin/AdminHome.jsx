import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { KpiCard, DashCard, LineChart, Donut, BarChart } from '../../components/dash/DashKit.jsx';

// Admin dashboard home. Every number comes from the database.
const MONTHS = 6;

function monthKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function AdminHome({ onNavigate }) {
  const { profile } = useAuth();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const count = (q) => q.then(({ count: c, error: e }) => { if (e) throw e; return c ?? 0; });
        const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(dayStart); dayEnd.setDate(dayEnd.getDate() + 1);
        const since = new Date(); since.setMonth(since.getMonth() - MONTHS + 1, 1); since.setHours(0, 0, 0, 0);

        const [students, teachers, admins, courses, classesToday, pendingAdmissions, pendingPayments, enrolRows, payRows, roleRows] = await Promise.all([
          count(supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student')),
          count(supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'teacher')),
          count(supabase.from('profiles').select('id', { count: 'exact', head: true }).in('role', ['admin', 'super_admin'])),
          count(supabase.from('courses').select('id', { count: 'exact', head: true })),
          count(supabase.from('classes').select('id', { count: 'exact', head: true }).gte('starts_at', dayStart.toISOString()).lt('starts_at', dayEnd.toISOString())),
          count(supabase.from('admissions').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
          count(supabase.from('payments').select('id', { count: 'exact', head: true }).eq('status', 'pending')),
          supabase.from('course_enrollments').select('enrolled_at').gte('enrolled_at', since.toISOString()).then(({ data }) => data ?? []),
          supabase.from('payments').select('amount, status').eq('status', 'approved').then(({ data }) => data ?? []),
          supabase.from('profiles').select('role').then(({ data }) => data ?? []),
        ]);
        if (!alive) return;

        // Enrollments per month for the last six months
        const buckets = {};
        for (let i = MONTHS - 1; i >= 0; i--) {
          const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
          buckets[monthKey(d)] = { label: d.toLocaleString('en', { month: 'short' }), value: 0 };
        }
        enrolRows.forEach((r) => {
          const k = monthKey(new Date(r.enrolled_at));
          if (buckets[k]) buckets[k].value += 1;
        });

        const revenue = payRows.reduce((s, p) => s + Number(p.amount || 0), 0);
        const roleCount = roleRows.reduce((m, r) => { m[r.role] = (m[r.role] || 0) + 1; return m; }, {});

        setStats({
          students, teachers, admins, courses, classesToday, pendingAdmissions, pendingPayments, revenue,
          enrolments: Object.values(buckets),
          roles: [
            { label: 'Students', value: roleCount.student || 0, color: '#2F6BFF' },
            { label: 'Teachers', value: roleCount.teacher || 0, color: '#7DBE3F' },
            { label: 'Admins', value: (roleCount.admin || 0) + (roleCount.super_admin || 0), color: '#F5A524' },
          ],
        });
      } catch (e) {
        if (alive) setError(e.message);
      }
    })();
    return () => { alive = false; };
  }, []);

  if (error) return <p className="notice">{error}</p>;
  if (!stats) return <p className="muted">Loading dashboard…</p>;

  const quick = [
    { label: 'Add user', icon: '👤', to: 'users' },
    { label: 'Create course', icon: '📚', to: 'courses' },
    { label: 'Schedule class', icon: '🎥', to: 'classes' },
    { label: 'Review payments', icon: '💳', to: 'payments' },
  ];

  return (
    <div className="dash">
      <div className="dash-hero">
        <div>
          <div className="dash-hello">Welcome back, {profile?.full_name || 'Admin'} 👋</div>
          <div className="muted">Let's English LMS · Admin dashboard</div>
        </div>
      </div>

      <div className="kpi-grid">
        <KpiCard tone="blue" icon="👥" label="Students" value={stats.students} />
        <KpiCard tone="violet" icon="🧑‍🏫" label="Teachers" value={stats.teachers} />
        <KpiCard tone="amber" icon="📚" label="Courses" value={stats.courses} />
        <KpiCard tone="green" icon="🎥" label="Classes today" value={stats.classesToday} />
      </div>

      <div className="kpi-grid kpi-grid-3">
        <KpiCard tone="rose" icon="🎓" label="Pending admissions" value={stats.pendingAdmissions} />
        <KpiCard tone="amber" icon="💳" label="Pending payments" value={stats.pendingPayments} />
        <KpiCard tone="green" icon="💰" label="Approved revenue" value={`PKR ${stats.revenue.toLocaleString()}`} />
      </div>

      <div className="dash-grid">
        <DashCard title="Enrollments, last 6 months" className="span-2">
          <LineChart points={stats.enrolments} />
        </DashCard>
        <DashCard title="Users by role">
          <Donut segments={stats.roles} centerLabel="users" centerValue={stats.roles.reduce((s, r) => s + r.value, 0)} />
        </DashCard>
        <DashCard title="Quick actions">
          <div className="quick-grid">
            {quick.map((q) => (
              <button key={q.label} className="quick" onClick={() => onNavigate?.(q.to)}>
                <span aria-hidden="true">{q.icon}</span> {q.label}
              </button>
            ))}
          </div>
        </DashCard>
        <DashCard title="Enrollments by month" className="span-2">
          <BarChart bars={stats.enrolments} />
        </DashCard>
      </div>
    </div>
  );
}
