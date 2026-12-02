import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';

export default function TeacherLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function handleLogin(e) {
    e.preventDefault();
    setBusy(true);
    setMessage('');

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setBusy(false);
      return setMessage(error.message);
    }

    // Only teachers and admins may enter the teacher panel
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).single();
    setBusy(false);

    if (profile?.role === 'teacher' || profile?.role === 'admin') {
      navigate('/teacher');
    } else {
      await supabase.auth.signOut();
      setMessage('This account does not have teacher access. Please contact the academy admin.');
    }
  }

  return (
    <section className="container auth-wrap">
      <div className="auth-frame">
        <div className="auth-card">
          <div className="auth-icon">🎓</div>
          <div>
            <h2>Teacher Login</h2>
            <p className="sub">Manage live classes, assignments and tests from one place.</p>
          </div>

          <form className="form" onSubmit={handleLogin}>
            <label>Email
              <input type="email" placeholder="teacher@academy.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
            <label>Password
              <input type="password" placeholder="Enter your password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>
            <button className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Signing you in...' : 'Enter Teacher Panel'}
            </button>
          </form>

          {message && <p className="notice">{message}</p>}
          <p className="auth-foot">Student? <Link to="/login">Sign in here</Link></p>
        </div>
      </div>
    </section>
  );
}
