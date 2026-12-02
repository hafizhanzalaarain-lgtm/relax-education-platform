import { useState } from 'react';
import { supabase } from '../lib/supabase.js';

const initial = { full_name: '', guardian_name: '', date_of_birth: '', phone: '', email: '', course: 'Mathematics', class_level: 'Class 6' };

export default function Admission() {
  const [form, setForm] = useState(initial);
  const [status, setStatus] = useState('');

  function update(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setStatus('Submitting...');
    const { error } = await supabase.from('admissions').insert(form);
    setStatus(error ? error.message : 'Application received. We will contact you soon.');
    if (!error) setForm(initial);
  }

  return (
    <section className="container narrow section">
      <h2>Online admission form</h2>
      <form className="form" onSubmit={handleSubmit}>
        <label>Full name *<input name="full_name" value={form.full_name} onChange={update} required /></label>
        <label>Father or guardian name *<input name="guardian_name" value={form.guardian_name} onChange={update} required /></label>
        <label>Date of birth *<input type="date" name="date_of_birth" value={form.date_of_birth} onChange={update} required /></label>
        <label>Mobile number *<input type="tel" name="phone" value={form.phone} onChange={update} required /></label>
        <label>Email<input type="email" name="email" value={form.email} onChange={update} /></label>
        <label>Course *
          <select name="course" value={form.course} onChange={update}>
            <option>Mathematics</option><option>English and Grammar</option><option>Science</option>
          </select>
        </label>
        <label>Class or level *
          <select name="class_level" value={form.class_level} onChange={update}>
            <option>Class 6</option><option>Class 7</option><option>Class 8</option><option>Class 9</option><option>Class 10</option>
          </select>
        </label>
        <button className="btn btn-primary">Submit application</button>
      </form>
      {status && <p className="notice">{status}</p>}
    </section>
  );
}
