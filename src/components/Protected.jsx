import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

// Usage: <Protected roles={['teacher', 'admin']}>...</Protected>
export default function Protected({ children, roles }) {
  const { session, role, loading } = useAuth();

  if (loading) return <p className="container">Loading...</p>;
  if (!session) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(role)) return <p className="container">You do not have access to this page.</p>;
  return children;
}
