import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Logo from './Logo.jsx';

export default function Navbar() {
  const { session, role, signOut } = useAuth();
  const navigate = useNavigate();

  async function handleSignOut() {
    await signOut();
    navigate('/');
  }

  return (
    <header className="navbar">
      <Link to="/" className="brand">
        <Logo size={40} />
        <span>
          Let's English LMS
          <small>Relax International Online Academy</small>
        </span>
      </Link>
      <nav className="nav-links">
        <NavLink to="/courses">Courses</NavLink>
        <NavLink to="/admission">Admission</NavLink>
        {session && <NavLink to="/dashboard">My Dashboard</NavLink>}
        {session && <NavLink to="/messages">Messages</NavLink>}
        {session && <NavLink to="/vocabulary">Vocabulary</NavLink>}
        {session && <NavLink to="/speaking">Speaking</NavLink>}
        <NavLink to="/blog">Blog</NavLink>
        {(role === 'super_admin' || role === 'admin') && <NavLink to="/admin">Admin Panel</NavLink>}
        {role === 'student' && <NavLink to="/student">My Panel</NavLink>}
        {(role === 'teacher' || role === 'admin' || role === 'super_admin') && <NavLink to="/teacher">Teacher Panel</NavLink>}
        {session ? (
          <button className="btn btn-ghost btn-sm" onClick={handleSignOut}>Sign Out</button>
        ) : (
          <>
            <Link className="btn btn-ghost btn-sm" to="/teacher-login">Teacher Login</Link>
            <Link className="btn btn-primary btn-sm" to="/login">Sign In</Link>
          </>
        )}
      </nav>
    </header>
  );
}
