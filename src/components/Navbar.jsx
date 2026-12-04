import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Logo from './Logo.jsx';

// Public site navigation: Home, About, Contact, Gallery, Admission, and Login only.
export default function Navbar() {
  const { session, role, signOut } = useAuth();
  const navigate = useNavigate();

  async function handleSignOut() {
    await signOut();
    navigate('/');
  }

  const panelLink = role === 'student' ? '/student' : (role === 'teacher' ? '/teacher' : (role === 'admin' || role === 'super_admin') ? '/admin' : null);
  const panelLabel = role === 'student' ? 'My Panel' : (role === 'teacher' ? 'Teacher Panel' : 'Admin Panel');

  return (
    <header className="navbar navbar-3d">
      <Link to="/" className="brand">
        <Logo size={40} />
        <span>
          Let's English LMS
          <small>Relax International Online Academy</small>
        </span>
      </Link>
      <nav className="nav-links">
        <NavLink to="/" end>Home</NavLink>
        <NavLink to="/about">About</NavLink>
        <NavLink to="/contact">Contact</NavLink>
        <NavLink to="/gallery">Gallery</NavLink>
        <NavLink to="/admission">Admission</NavLink>
        {session && panelLink && <NavLink to={panelLink}>{panelLabel}</NavLink>}
        {session ? (
          <button className="btn btn-ghost btn-sm" onClick={handleSignOut}>Sign Out</button>
        ) : (
          <Link className="btn btn-primary btn-sm" to="/login">Login</Link>
        )}
      </nav>
    </header>
  );
}
