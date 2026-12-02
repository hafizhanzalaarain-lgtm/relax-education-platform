import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';

export default function CourseDetail() {
  const { courseId } = useParams();
  const [course, setCourse] = useState(null);
  const [tests, setTests] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [classes, setClasses] = useState([]);

  useEffect(() => {
    supabase.from('courses').select('*').eq('id', courseId).single().then(({ data }) => setCourse(data));
    supabase.from('tests').select('id, title, duration_minutes').eq('course_id', courseId).eq('published', true)
      .then(({ data }) => setTests(data ?? []));
    supabase.from('assignments').select('id, title, due_at').eq('course_id', courseId)
      .then(({ data }) => setAssignments(data ?? []));
    supabase.from('live_classes').select('id, title, starts_at').eq('course_id', courseId).order('starts_at')
      .then(({ data }) => setClasses(data ?? []));
  }, [courseId]);

  if (!course) return <p className="container section">Loading...</p>;

  return (
    <section className="container section">
      <h2>{course.title}</h2>
      <p className="lead">{course.description}</p>

      <h3>Live classes</h3>
      <ul className="list">
        {classes.map((c) => (
          <li key={c.id}><Link to={`/live/${c.id}`}>{c.title}</Link> · {new Date(c.starts_at).toLocaleString()}</li>
        ))}
        {!classes.length && <li>No live classes scheduled.</li>}
      </ul>

      <h3>Assignments</h3>
      <ul className="list">
        {assignments.map((a) => <li key={a.id}>{a.title} · due {a.due_at ? new Date(a.due_at).toLocaleDateString() : 'not set'}</li>)}
        {!assignments.length && <li>No assignments yet.</li>}
      </ul>

      <h3>Tests</h3>
      <ul className="list">
        {tests.map((t) => <li key={t.id}><Link to={`/tests/${t.id}`}>{t.title}</Link> · {t.duration_minutes} min</li>)}
        {!tests.length && <li>No tests published yet.</li>}
      </ul>
    </section>
  );
}
