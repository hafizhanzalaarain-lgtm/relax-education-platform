import { useState } from 'react';
import { supabase } from '../lib/supabase.js';

const initial = { full_name: '', guardian_name: '', date_of_birth: '', phone: '', email: '', course: 'Mathematics', class_level: 'Class 6' };

export default function Admission() {
  const [form, setForm] = useState(initial);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  function update(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setStatus('');
    const { error } = await supabase.from('admissions').insert(form);
    setBusy(false);
    setStatus(error ? error.message : 'Application received. Our team will contact you soon.');
    if (!error) setForm(initial);
  }

  return (
    <section className="container narrow section">
      <div className="section-head">
        <span className="pill">Admissions open</span>
        <h2>Online Admission Form</h2>
        <p>Fields marked <span style={{ color: '#e11d48' }}>*</span> are required.</p>
      </div>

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
              <option>Class 6</option><option>Class 7</option><option>Class 8</option><option>Class 9</option><option>Class 10</option>
            </select>
          </label>
          <label style={{ gridColumn: '1 / -1' }}>Course <span className="req">*</span>
            <select name="course" value={form.course} onChange={update}>
              <option>Mathematics</option><option>English and Grammar</option><option>Science</option>
            </select>
          </label>
        </div>

        <div className="form-actions">
          <span className="form-hint">By submitting, you agree to the academy policies.</span>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Submitting...' : 'Submit Application'}</button>
        </div>
      </form>

      {status && <p className="notice">{status}</p>}
    </section>
  );
}
