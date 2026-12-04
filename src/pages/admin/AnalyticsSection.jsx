import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';

// Live counts from the database. Each figure respects the same access rules as the rest of the app.
async function count(table, filter) {
  let q = supabase.from(table).select('*', { count: 'exact', head: true });
  if (filter) q = filter(q);
  const { count: n, error } = await q;
  return error ? null : n;
}

export default function AnalyticsSection() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    Promise.all([
      count('profiles', (q) => q.eq('role', 'student')),
      count('profiles', (q) => q.eq('role', 'teacher')),
      count('courses', (q) => q.eq('is_published', true)),
      count('course_enrollments'),
      count('classes'),
      count('class_attendance'),
      count('quiz_attempts'),
      count('submissions'),
      count('certificates'),
      count('admissions', (q) => q.eq('status', 'pending')),
    ]).then(([students, teachers, courses, enrollments, classes, attendance, attempts, submissions, certificates, pendingAdmissions]) => {
      setStats({ students, teachers, courses, enrollments, classes, attendance, attempts, submissions, certificates, pendingAdmissions });
    });
  }, []);

  if (!stats) return <p>Loading figures...</p>;

  const cards = [
    ['Students', stats.students],
    ['Teachers', stats.teachers],
    ['Published courses', stats.courses],
    ['Enrollments', stats.enrollments],
    ['Live classes', stats.classes],
    ['Attendance records', stats.attendance],
    ['Quiz attempts', stats.attempts],
    ['Assignment submissions', stats.submissions],
    ['Certificates issued', stats.certificates],
    ['Pending admissions', stats.pendingAdmissions],
  ];

  return (
    <div className="section-stack">
      <div className="grid-2">
        {cards.map(([label, value]) => (
          <div key={label} className="card form-card">
            <p className="muted small">{label}</p>
            <p style={{ fontSize: 28, margin: 0 }}>{value ?? '—'}</p>
          </div>
        ))}
      </div>
      <p className="muted small">Counts are live. A dash means the figure could not be loaded, usually because a migration has not run yet.</p>
    </div>
  );
}
