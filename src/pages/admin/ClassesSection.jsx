import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';

// Schedule live classes, open their rooms, and export attendance. Admins see and manage all classes.
export default function ClassesSection() {
  const { session, profile } = useAuth();
  const isAdmin = ['super_admin', 'admin'].includes(profile?.role);
  const [courses, setCourses] = useState([]);
  const [classes, setClasses] = useState([]);
  const [form, setForm] = useState({ course_id: '', title: '', starts_at: '', duration_minutes: 60 });
  const [openAttendance, setOpenAttendance] = useState(null); // class id
  const [attendance, setAttendance] = useState([]);
  const [notice, setNotice] = useState('');

  async function load() {
    const [c, k] = await Promise.all([
      supabase.from('courses').select('id, title').order('title'),
      supabase.from('classes').select('id, title, starts_at, duration_minutes, status, course_id, teacher_id, courses(title)').order('starts_at', { ascending: false }),
    ]);
    setCourses(c.data ?? []);
    setClasses(k.data ?? []);
    if (!form.course_id && c.data?.length) setForm((f) => ({ ...f, course_id: c.data[0].id }));
  }

  useEffect(() => { load(); }, []);

  async function create(e) {
    e.preventDefault();
    if (!form.course_id || !form.title || !form.starts_at) return setNotice('Choose a course, title and start time.');
    const { error } = await supabase.from('classes').insert({
      course_id: form.course_id,
      title: form.title,
      starts_at: new Date(form.starts_at).toISOString(),
      duration_minutes: Number(form.duration_minutes) || 60,
      teacher_id: session.user.id,
    });
    setNotice(error ? error.message : 'Class scheduled.');
    if (!error) setForm({ ...form, title: '', starts_at: '' });
    load();
  }

  async function setStatus(c, status) {
    const { error } = await supabase.from('classes').update({ status }).eq('id', c.id);
    setNotice(error ? error.message : `Class ${status}.`);
    load();
  }

  async function remove(c) {
    if (!window.confirm(`Delete class "${c.title}"?`)) return;
    const { error } = await supabase.from('classes').delete().eq('id', c.id);
    setNotice(error ? error.message : 'Class deleted.');
    load();
  }

  async function showAttendance(c) {
    setOpenAttendance(c.id);
    const { data, error } = await supabase.from('class_attendance')
      .select('student_id, joined_at, left_at, profiles(full_name)').eq('class_id', c.id).order('joined_at');
    if (error) return setNotice(error.message);
    setAttendance(data ?? []);
  }

  function downloadCsv(c) {
    supabase.from('class_attendance').select('student_id, joined_at, left_at, profiles(full_name)')
      .eq('class_id', c.id).order('joined_at')
      .then(({ data, error }) => {
        if (error) return setNotice(error.message);
        const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const lines = [['Student', 'Joined', 'Left', 'Minutes'].join(',')];
        for (const r of data ?? []) {
          const mins = r.left_at ? Math.round((new Date(r.left_at) - new Date(r.joined_at)) / 60000) : '';
          lines.push([esc(r.profiles?.full_name), esc(r.joined_at), esc(r.left_at), mins].join(','));
        }
        const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `attendance-${c.title.replace(/\W+/g, '-')}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      });
  }

  return (
    <div className="section-stack">
      <form className="card form-card form" onSubmit={create}>
        <h3>Schedule a live class</h3>
        <div className="form-grid">
          <label>Course
            <select value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })}>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
          <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Quadratic equations, part 2" required /></label>
          <label>Start<input type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} required /></label>
          <label>Duration (minutes)<input type="number" min="15" max="360" value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })} /></label>
        </div>
        <div className="form-actions"><button className="btn btn-primary">Schedule class</button></div>
      </form>

      <div className="card form-card">
        <h3>Classes ({classes.length})</h3>
        <table className="table">
          <thead><tr><th>Class</th><th>Course</th><th>Starts</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {classes.map((c) => (
              <tr key={c.id}>
                <td>{c.title}</td>
                <td>{c.courses?.title || '—'}</td>
                <td>{new Date(c.starts_at).toLocaleString()}</td>
                <td>
                  <select value={c.status} onChange={(e) => setStatus(c, e.target.value)}>
                    {['scheduled', 'live', 'ended', 'cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </td>
                <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <Link className="btn btn-ghost btn-sm" to={`/live/${c.id}`}>Open room</Link>
                  <button className="btn btn-ghost btn-sm" onClick={() => showAttendance(c)}>Attendance</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => downloadCsv(c)}>CSV</button>
                  {isAdmin && <button className="btn btn-ghost btn-sm" onClick={() => remove(c)}>Delete</button>}
                </td>
              </tr>
            ))}
            {!classes.length && <tr><td colSpan={5}>No classes yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {openAttendance && (
        <div className="card form-card">
          <div className="row-item">
            <h3>Attendance</h3>
            <button className="btn btn-ghost btn-sm" onClick={() => setOpenAttendance(null)}>Close</button>
          </div>
          <table className="table">
            <thead><tr><th>Student</th><th>Joined</th><th>Left</th><th>Minutes</th></tr></thead>
            <tbody>
              {attendance.map((a) => (
                <tr key={a.student_id}>
                  <td>{a.profiles?.full_name || 'Student'}</td>
                  <td>{new Date(a.joined_at).toLocaleTimeString()}</td>
                  <td>{a.left_at ? new Date(a.left_at).toLocaleTimeString() : 'In class'}</td>
                  <td>{a.left_at ? Math.round((new Date(a.left_at) - new Date(a.joined_at)) / 60000) : '—'}</td>
                </tr>
              ))}
              {!attendance.length && <tr><td colSpan={4}>No attendance recorded.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}
