import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';

// One-time setup: creates the first Super Admin. Locks itself once a Super Admin exists.
export default function Setup() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [exists, setExists] = useState(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.rpc('super_admin_exists').then(({ data, error }) => {
      if (error) setMessage(error.message);
      setExists(Boolean(data));
    });
  }, []);

  async function handleRegister(e) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    setBusy(false);
    if (error) return setMessage(error.message);
    if (!data.session) {
      setMessage('Account created. Confirm your email, then open this page again and log in to finish setup.');
    }
  }

  async function handleClaim() {
    setBusy(true);
    setMessage('');
    const { error } = await supabase.rpc('claim_first_super_admin');
    setBusy(false);
    if (error) return setMessage(error.message);
    navigate('/dashboard');
  }

  if (loading || exists === null) return <p className="container section">Loading...</p>;

  if (exists) {
    return (
      <section className="container narrow section">
        <div className="card">
          <h2>Setup already complete</h2>
          <p>A Super Admin is already set up for this academy.</p>
          <Link className="btn btn-primary" to="/login">Go to login</Link>
        </div>
      </section>
    );
  }

  return (
    <section className="container narrow section">
      <div className="section-head">
        <span className="pill">One-time setup</span>
        <h2>Create the Super Admin</h2>
        <p>This account gets full control of the academy. Use a strong password and keep it safe.</p>
      </div>

      {!session ? (
        <form className="card form form-card" onSubmit={handleRegister}>
          <label>Full name
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </label>
          <label>Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label>Password
            <input type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          <div className="form-actions">
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Creating...' : 'Create account'}</button>
          </div>
        </form>
      ) : (
        <div className="card form-card">
          <p>Logged in as <strong>{session.user.email}</strong>.</p>
          <div className="form-actions">
            <button className="btn btn-primary" onClick={handleClaim} disabled={busy}>
              {busy ? 'Setting up...' : 'Make me Super Admin'}
            </button>
          </div>
        </div>
      )}

      {message && <p className="notice">{message}</p>}
    </section>
  );
}
