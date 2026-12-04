import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';

// Public page: anyone can check a certificate by its serial number.
export default function Verify() {
  const { serial } = useParams();
  const [result, setResult] = useState(undefined); // undefined = loading, null = not found

  useEffect(() => {
    supabase.rpc('verify_certificate', { p_serial: serial }).then(({ data, error }) => {
      setResult(error ? null : (data?.[0] ?? null));
    });
  }, [serial]);

  return (
    <section className="container narrow section">
      <div className="section-head">
        <span className="pill">Certificate verification</span>
        <h2>Check a certificate</h2>
      </div>
      {result === undefined && <p>Checking...</p>}
      {result === null && (
        <div className="card form-card">
          <p>No certificate matches serial <strong>{serial}</strong>. Check the number and try again.</p>
        </div>
      )}
      {result && (
        <div className="card form-card">
          <p className="pill ok">Valid</p>
          <p><strong>{result.student_name || 'Student'}</strong> completed <strong>{result.course_title || 'the course'}</strong>.</p>
          <p className="muted small">Issued {new Date(result.issued_at).toLocaleDateString()} · Serial <code>{result.serial}</code></p>
        </div>
      )}
    </section>
  );
}
