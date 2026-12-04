import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { Award } from '../../components/icons.js';

// Student certificates: every certificate issued to this student, with the printable view and public verification link.
export default function StudentCertificates() {
  const { session } = useAuth();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session) return;
    supabase.from('certificates')
      .select('id, serial, issued_at, courses(title)')
      .eq('student_id', session.user.id)
      .order('issued_at', { ascending: false })
      .then(({ data, error: e }) => { if (e) setError(e.message); else setItems(data ?? []); });
  }, [session]);

  if (error) return <p className="notice">{error}</p>;
  if (!items) return <p className="muted">Loading certificates…</p>;

  return (
    <section className="section-stack">
      <h2 className="page-title">My certificates</h2>
      {items.length === 0 && <p className="muted">No certificates yet. They appear here after your course is completed and the academy issues them.</p>}
      <div className="ad-row ad-row-3">
        {items.map((c) => (
          <div key={c.id} className="card2 cert-card">
            <Award size={28} />
            <div className="cert-title">{c.courses?.title || 'Course'}</div>
            <div className="muted small">Issued {new Date(c.issued_at).toLocaleDateString()}</div>
            <div className="row-actions">
              <Link className="btn btn-primary btn-sm" to={`/certificate/${c.serial}`}>View and print</Link>
              <Link className="btn btn-ghost btn-sm" to={`/verify/${c.serial}`}>Verify</Link>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
