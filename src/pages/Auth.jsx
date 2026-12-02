import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Auth() {
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    const result = mode === 'login'
      ? await signIn(email, password)
      : await signUp(email, password, fullName);
    setBusy(false);
    if (result.error) {
      setMessage(result.error.message);
    } else if (mode === 'register') {
      setMessage('Account created. Check your email to confirm, then log in.');
    } else {
      navigate('/dashboard');
    }
  }

  return (
    <section className="container narrow section">
      <div className="card">
        <h2>{mode === 'login' ? 'Login' : 'Create account'}</h2>
        <form onSubmit={handleSubmit} className="form">
          {mode === 'register' && (
            <label>Full name<input value={fullName} onChange={(e) => setFullName(e.target.value)} required /></label>
          )}
          <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          <label>Password<input type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Please wait...' : mode === 'login' ? 'Login' : 'Register'}</button>
        </form>
        {message && <p className="notice">{message}</p>}
        <button className="link-btn" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'New student? Create an account' : 'Already have an account? Login'}
        </button>
      </div>
    </section>
  );
}
