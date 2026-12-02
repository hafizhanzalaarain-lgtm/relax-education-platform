import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';

export default function Courses() {
  const [courses, setCourses] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.from('courses').select('id, title, description').order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setError(error.message);
        else setCourses(data ?? []);
      });
  }, []);

  return (
    <section className="container section">
      <h2>Courses</h2>
      {error && <p className="notice">{error}</p>}
      <div className="grid-3">
        {courses.map((c) => (
          <Link key={c.id} to={`/courses/${c.id}`} className="card card-link">
            <h3>{c.title}</h3>
            <p>{c.description}</p>
          </Link>
        ))}
      </div>
      {!courses.length && !error && <p>No courses yet.</p>}
    </section>
  );
}
