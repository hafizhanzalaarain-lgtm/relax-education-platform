import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function Dashboard() {
  const { profile, session } = useAuth();
  const [attempts, setAttempts] = useState([]);

  useEffect(() => {
    supabase.from('attempts').select('id, score, submitted_at, tests(title)')
      .eq('student_id', session.user.id).order('submitted_at', { ascending: false })
      .then(({ data }) => setAttempts(data ?? []));
  }, [session]);

  return (
    <section className="container section">
      <h2>Welcome, {profile?.full_name || session.user.email}</h2>
      <p className="lead">Role: {profile?.role ?? 'student'}</p>

      <h3>Your test results</h3>
      <ul className="list">
        {attempts.map((a) => (
          <li key={a.id}>{a.tests?.title}: score {a.score ?? 'pending review'} · {new Date(a.submitted_at).toLocaleDateString()}</li>
        ))}
        {!attempts.length && <li>No attempts yet. <Link to="/courses">Browse courses</Link></li>}
      </ul>
    </section>
  );
}
