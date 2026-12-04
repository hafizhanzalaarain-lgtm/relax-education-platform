import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';

// Student view of a course's published lessons, with completion ticks and a progress bar.
export default function LessonsList({ courseId, userId }) {
  const [lessons, setLessons] = useState([]);
  const [done, setDone] = useState(new Set());
  const [open, setOpen] = useState(null);
  const [notice, setNotice] = useState('');

  async function load() {
    const [l, p] = await Promise.all([
      supabase.from('lessons').select('id, title, body, position').eq('course_id', courseId).eq('published', true).order('position'),
      supabase.from('lesson_progress').select('lesson_id').eq('student_id', userId),
    ]);
    if (l.error || p.error) return setNotice((l.error || p.error).message);
    setLessons(l.data ?? []);
    setDone(new Set((p.data ?? []).map((x) => x.lesson_id)));
  }

  useEffect(() => { load(); }, [courseId, userId]);

  async function toggle(lesson) {
    if (done.has(lesson.id)) {
      const { error } = await supabase.from('lesson_progress').delete().eq('lesson_id', lesson.id).eq('student_id', userId);
      if (error) return setNotice(error.message);
    } else {
      const { error } = await supabase.from('lesson_progress').insert({ lesson_id: lesson.id, student_id: userId });
      if (error) return setNotice(error.message);
    }
    load();
  }

  const completed = lessons.filter((l) => done.has(l.id)).length;
  const pct = lessons.length ? Math.round((completed / lessons.length) * 100) : 0;

  return (
    <div className="card2">
      <h3>Lessons</h3>
      {lessons.length === 0 && <p className="muted small">No lessons published yet.</p>}
      {lessons.length > 0 && (
        <>
          <div className="progress-bar"><div style={{ width: `${pct}%` }} /></div>
          <p className="muted small">{completed} of {lessons.length} completed ({pct}%)</p>
        </>
      )}
      <ul className="list">
        {lessons.map((l) => (
          <li key={l.id} style={{ marginBottom: 8 }}>
            <label className="row-actions">
              <input type="checkbox" checked={done.has(l.id)} onChange={() => toggle(l)} />
              <button className="btn btn-ghost btn-sm" onClick={() => setOpen(open === l.id ? null : l.id)}>{l.position}. {l.title}</button>
            </label>
            {open === l.id && <p style={{ whiteSpace: 'pre-wrap' }}>{l.body}</p>}
          </li>
        ))}
      </ul>
      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}
