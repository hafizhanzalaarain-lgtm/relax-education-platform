import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';

// Printable certificate in the chosen design. Print, then choose "Save as PDF".
// Uses the public verification lookup, so it shows nothing the verify page does not.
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
        @page { size: A4 landscape; margin: 0; }
        @media print {
          body * { visibility: hidden; }
          .cert-sheet, .cert-sheet * { visibility: visible; }
          .cert-sheet { position: absolute; left: 0; top: 0; width: 100%; height: 100%; box-shadow: none; border-radius: 0; }
          .no-print { display: none !important; }
        }
      `}</style>
      <div className="no-print form-actions" style={{ marginBottom: 12 }}>
        <button className="btn btn-primary" onClick={() => window.print()}>Print or save as PDF</button>
      </div>
      <CertificateArt cert={cert} />
    </section>
  );
}

export function CertificateArt({ cert }) {
  const date = new Date(cert.issued_at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const verifyUrl = `${window.location.origin}/verify/${cert.serial}`;
  const common = {
    name: cert.student_name || 'Student',
    course: cert.course_title || 'the course',
    date,
    serial: cert.serial,
    verifyUrl,
  };
  if (cert.design === 'modern') return <Modern {...common} />;
  if (cert.design === 'minimal') return <Minimal {...common} />;
  return <Classic {...common} />;
}

const sheetBase = {
  position: 'relative',
  width: '100%',
  maxWidth: 980,
  aspectRatio: '1.414 / 1',
  margin: '0 auto',
  boxSizing: 'border-box',
  textAlign: 'center',
  overflow: 'hidden',
  borderRadius: 10,
  boxShadow: '0 14px 40px rgba(0,0,0,0.25)',
};

function Footer({ date, serial, verifyUrl, color }) {
  return (
    <div style={{ position: 'absolute', left: '7%', right: '7%', bottom: '5%', display: 'flex', justifyContent: 'space-between', fontSize: 'clamp(9px, 1.2vw, 13px)', color }}>
      <span>Issued {date}</span>
      <span>Serial {serial}</span>
      <span>Verify: {verifyUrl}</span>
    </div>
  );
}

// Classic Gold: cream paper, double gold frame, serif lettering.
function Classic({ name, course, date, serial, verifyUrl }) {
  return (
    <div className="cert-sheet" style={{ ...sheetBase, background: 'linear-gradient(135deg,#FFFBEF,#F7EFD9)', color: '#1C1B19', fontFamily: 'Georgia, serif' }}>
      <div style={{ position: 'absolute', inset: '3%', border: '3px solid #B8862B', borderRadius: 6 }} />
      <div style={{ position: 'absolute', inset: '4.5%', border: '1px solid #E8C77A', borderRadius: 4 }} />
      <div style={{ position: 'absolute', top: '9%', width: '100%' }}>
        <div style={{ fontSize: 'clamp(10px, 1.4vw, 15px)', letterSpacing: '0.3em', color: '#8A6418' }}>RELAX INTERNATIONAL ONLINE ACADEMY</div>
        <div style={{ fontSize: 'clamp(24px, 4.4vw, 50px)', margin: '2.5% 0 0', color: '#0F4C5C', fontWeight: 700 }}>Certificate of Completion</div>
      </div>
      <div style={{ position: 'absolute', top: '42%', width: '100%', transform: 'translateY(-50%)' }}>
        <div style={{ fontSize: 'clamp(11px, 1.6vw, 17px)', fontStyle: 'italic' }}>This certifies that</div>
        <div style={{ fontSize: 'clamp(26px, 4.6vw, 52px)', margin: '2% 0', fontWeight: 700, color: '#1C1B19' }}>{name}</div>
        <div style={{ fontSize: 'clamp(11px, 1.6vw, 17px)', fontStyle: 'italic' }}>has successfully completed</div>
        <div style={{ fontSize: 'clamp(16px, 2.8vw, 30px)', margin: '2% 0 0', color: '#0F4C5C' }}>{course}</div>
      </div>
      <Footer date={date} serial={serial} verifyUrl={verifyUrl} color="#6B5A2E" />
    </div>
  );
}

// Modern Teal: teal header band, gold accent line, sans-serif lettering.
function Modern({ name, course, date, serial, verifyUrl }) {
  return (
    <div className="cert-sheet" style={{ ...sheetBase, background: '#FCFBF8', color: '#1C1B19', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '24%', background: 'linear-gradient(120deg,#14707F,#0F4C5C)' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: '24%', height: '1.2%', background: '#E8A33D' }} />
      <div style={{ position: 'absolute', top: '6%', width: '100%', color: '#F7F5F0' }}>
        <div style={{ fontSize: 'clamp(10px, 1.4vw, 14px)', letterSpacing: '0.25em', fontWeight: 800 }}>RELAX INTERNATIONAL ONLINE ACADEMY</div>
        <div style={{ fontSize: 'clamp(22px, 4vw, 44px)', fontWeight: 800, marginTop: '1%' }}>Certificate of Completion</div>
      </div>
      <div style={{ position: 'absolute', top: '36%', width: '100%' }}>
        <div style={{ fontSize: 'clamp(11px, 1.5vw, 16px)', color: '#5B5852' }}>Awarded to</div>
        <div style={{ fontSize: 'clamp(26px, 4.6vw, 50px)', margin: '2% 0', fontWeight: 800, color: '#0F4C5C' }}>{name}</div>
        <div style={{ fontSize: 'clamp(11px, 1.5vw, 16px)', color: '#5B5852' }}>for successfully completing</div>
        <div style={{ fontSize: 'clamp(16px, 2.6vw, 28px)', margin: '2% 0 0', fontWeight: 700 }}>{course}</div>
      </div>
      <Footer date={date} serial={serial} verifyUrl={verifyUrl} color="#5B5852" />
    </div>
  );
}

// Minimal: white page, one thin rule, lots of space.
function Minimal({ name, course, date, serial, verifyUrl }) {
  return (
    <div className="cert-sheet" style={{ ...sheetBase, background: '#FFFFFF', color: '#141413', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", border: '1px solid #E4E0D6' }}>
      <div style={{ position: 'absolute', top: '10%', width: '100%' }}>
        <div style={{ fontSize: 'clamp(10px, 1.3vw, 13px)', letterSpacing: '0.3em', color: '#B26B12', fontWeight: 800 }}>RELAX INTERNATIONAL ONLINE ACADEMY</div>
        <div style={{ fontSize: 'clamp(20px, 3.4vw, 36px)', fontWeight: 300, marginTop: '2%' }}>Certificate of Completion</div>
      </div>
      <div style={{ position: 'absolute', top: '36%', width: '100%' }}>
        <div style={{ fontSize: 'clamp(11px, 1.4vw, 15px)', color: '#5B5852' }}>Presented to</div>
        <div style={{ fontSize: 'clamp(24px, 4.2vw, 46px)', margin: '2% 0', fontWeight: 700 }}>{name}</div>
        <div style={{ width: '18%', height: 2, background: '#E8A33D', margin: '2% auto' }} />
        <div style={{ fontSize: 'clamp(11px, 1.4vw, 15px)', color: '#5B5852' }}>for completing</div>
        <div style={{ fontSize: 'clamp(15px, 2.4vw, 26px)', margin: '1% 0 0' }}>{course}</div>
      </div>
      <Footer date={date} serial={serial} verifyUrl={verifyUrl} color="#7A766E" />
    </div>
  );
}
