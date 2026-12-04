import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';

// Send an in-app notification to everyone, students, staff, or one course's students.
// Students see them on their dashboard.
export default function NotificationsSection() {
  const [courses, setCourses] = useState([]);
  const [form, setForm] = useState({ title: '', body: '', link: '', audience: 'students', course_id: '' });
  const [sent, setSent] = useState(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    supabase.from('courses').select('id, title').order('title').then(({ data }) => setCourses(data ?? []));
  }, []);

  async function send(e) {
    e.preventDefault();
    if (form.audience === 'course' && !form.course_id) return setNotice('Choose a course.');
    const { data, error } = await supabase.rpc('send_notification', {
      p_title: form.title,
      p_body: form.body,
      p_link: form.link || null,
      p_audience: form.audience,
      p_course_id: form.audience === 'course' ? form.course_id : null,
    });
    if (error) return setNotice(error.message);
    setSent(data);
    setNotice(`Sent to ${data} people.`);
    setForm({ ...form, title: '', body: '', link: '' });
  }

  return (
    <div className="card form-card form">
      <form onSubmit={send} className="section-stack">
        <label>Audience
          <select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
            <option value="students">All students</option>
            <option value="staff">All staff (teachers and admins)</option>
            <option value="all">Everyone</option>
            <option value="course">Students of one course</option>
          </select>
        </label>
        {form.audience === 'course' && (
          <label>Course
            <select value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })}>
              <option value="">Choose a course</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
        )}
        <label>Title<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
        <label>Message<textarea rows={3} required value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></label>
        <label>Link (optional, e.g. /courses/…)<input value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} /></label>
        <button className="btn btn-primary">Send notification</button>
      </form>
      {notice && <p className="notice">{notice}{sent !== null ? '' : ''}</p>}
    </div>
  );
}
