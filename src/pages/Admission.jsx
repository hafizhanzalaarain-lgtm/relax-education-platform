import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { loadAdmission, ADMISSION_DEFAULTS } from '../lib/admission.js';

const initial = { full_name: '', guardian_name: '', date_of_birth: '', phone: '', email: '', course: 'Mathematics', class_level: 'Class 6' };

export default function Admission() {
  const [cfg, setCfg] = useState(ADMISSION_DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState(initial);

  useEffect(() => {
    loadAdmission().then((c) => { setCfg(c); setLoaded(true); setForm((f) => ({ ...f, course: c.courses[0] || f.course, class_level: c.class_levels[0] || f.class_level })); });
  }, []);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  function update(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setStatus('');
    const { error } = await supabase.from('admissions').insert({ ...form, date_of_birth: form.date_of_birth || null, email: form.email || null });
    setBusy(false);
    setStatus(error ? error.message : 'Application received. Our team will contact you soon.');
    if (!error) setForm(initial);
  }

  return (
    <section className="container narrow section">
      <div className="section-head">
        <span className="pill">{cfg.open ? 'Admissions open' : 'Admissions closed'}</span>
        <h2>{cfg.title}</h2>
        <p>{cfg.intro}</p>
        {cfg.deadline && <p className="muted small">Last date to apply: {new Date(cfg.deadline).toLocaleDateString()}</p>}
      </div>

      {loaded && !cfg.open && (
        <div className="card form-card"><p>Applications are closed right now. Please check back later.</p></div>
      )}
      {(!loaded || cfg.open) && (

      <form className="card form form-card" onSubmit={handleSubmit}>
        <div className="form-grid">
          <label>Full name <span className="req">*</span>
            <input name="full_name" placeholder="Student full name" value={form.full_name} onChange={update} required />
          </label>
          <label>Father or guardian name <span className="req">*</span>
            <input name="guardian_name" placeholder="Guardian full name" value={form.guardian_name} onChange={update} required />
          </label>
          <label>Date of birth <span className="req">*</span>
            <input type="date" name="date_of_birth" value={form.date_of_birth} onChange={update} required />
          </label>
          <label>Mobile number <span className="req">*</span>
            <input type="tel" name="phone" placeholder="+92 300 0000000" value={form.phone} onChange={update} required />
          </label>
          <label>Email
            <input type="email" name="email" placeholder="name@email.com" value={form.email} onChange={update} />
          </label>
          <label>Class or level <span className="req">*</span>
            <select name="class_level" value={form.class_level} onChange={update}>
              {cfg.class_levels.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label style={{ gridColumn: '1 / -1' }}>Course <span className="req">*</span>
            <select name="course" value={form.course} onChange={update}>
              {cfg.courses.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>

        <div className="form-actions">
          <span className="form-hint">By submitting, you agree to the academy policies.</span>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Submitting...' : 'Submit Application'}</button>
        </div>
      </form>

      )}
      {status && <p className="notice">{status}</p>}
    </section>
  );
}
