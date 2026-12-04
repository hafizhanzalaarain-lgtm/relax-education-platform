import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';

// Printable certificate. Use the browser's Print, then choose "Save as PDF".
// Uses the same public lookup as verification, so it shows no more than the verify page does.
export default function Certificate() {
  const { serial } = useParams();
  const [cert, setCert] = useState(undefined);

  useEffect(() => {
    supabase.rpc('verify_certificate', { p_serial: serial }).then(({ data, error }) => {
      setCert(error ? null : (data?.[0] ?? null));
    });
  }, [serial]);

  if (cert === undefined) return <p className="container section">Loading...</p>;
  if (cert === null) return <p className="container section">Certificate not found.</p>;

  return (
    <section className="container section">
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .cert-sheet, .cert-sheet * { visibility: visible; }
          .cert-sheet { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none; }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="no-print form-actions" style={{ marginBottom: 12 }}>
        <button className="btn btn-primary" onClick={() => window.print()}>Print or save as PDF</button>
      </div>

      <div className="cert-sheet" style={sheet}>
        <p style={{ letterSpacing: 4, fontSize: 14, color: '#6b5b95', margin: 0 }}>RELAX INTERNATIONAL ONLINE ACADEMY</p>
        <h1 style={{ fontSize: 44, margin: '18px 0 8px', color: '#3b2fd6' }}>Certificate of Completion</h1>
        <p style={{ margin: '24px 0 4px' }}>This certifies that</p>
        <p style={{ fontSize: 32, margin: '8px 0', fontWeight: 700 }}>{cert.student_name || 'Student'}</p>
        <p style={{ margin: '4px 0' }}>has successfully completed</p>
        <p style={{ fontSize: 24, margin: '8px 0 28px', fontWeight: 600 }}>{cert.course_title || 'the course'}</p>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#555', marginTop: 40 }}>
          <span>Issued {new Date(cert.issued_at).toLocaleDateString()}</span>
          <span>Serial {cert.serial}</span>
        </div>
        <p style={{ fontSize: 12, color: '#777', marginTop: 16 }}>Verify at {window.location.origin}/verify/{cert.serial}</p>
      </div>
    </section>
  );
}

const sheet = {
  background: '#fff',
  color: '#1a1a1a',
  border: '8px double #f5b942',
  borderRadius: 8,
  padding: '56px 48px',
  textAlign: 'center',
  maxWidth: 900,
  margin: '0 auto',
  boxShadow: '0 10px 30px rgba(0,0,0,0.25)',
};
