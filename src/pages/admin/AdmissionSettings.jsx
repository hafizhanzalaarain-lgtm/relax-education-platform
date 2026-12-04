import { useEffect, useState } from 'react';
import { loadAdmission, saveAdmission } from '../../lib/admission.js';

const lines = (arr) => (arr || []).join('\n');
const fromLines = (text) => text.split('\n').map((x) => x.trim()).filter(Boolean);

// Controls the public admission form: open or closed, title, text, last date, courses and class levels.
export default function AdmissionSettings() {
  const [cfg, setCfg] = useState(null);
  const [courses, setCourses] = useState('');
  const [levels, setLevels] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    loadAdmission().then((c) => { setCfg(c); setCourses(lines(c.courses)); setLevels(lines(c.class_levels)); });
  }, []);

  if (!cfg) return <p className="muted">Loading form settings…</p>;

  async function save(e) {
    e.preventDefault();
    const value = { ...cfg, courses: fromLines(courses), class_levels: fromLines(levels) };
    if (!value.courses.length) return setNotice('Add at least one course.');
    if (!value.class_levels.length) return setNotice('Add at least one class level.');
    const { error } = await saveAdmission(value);
    setNotice(error ? error.message : (value.open ? 'Saved. The form is open for applications.' : 'Saved. The form is closed.'));
  }

  return (
    <form onSubmit={save} className="card2 form">
      <h3>Public admission form settings</h3>
      <label className="row-actions">
        <input type="checkbox" checked={cfg.open} onChange={(e) => setCfg({ ...cfg, open: e.target.checked })} />
        Applications are open (form is visible on the website)
      </label>
      <div className="form-grid">
        <label>Form title<input value={cfg.title} onChange={(e) => setCfg({ ...cfg, title: e.target.value })} /></label>
        <label>Last date to apply<input type="date" value={cfg.deadline || ''} onChange={(e) => setCfg({ ...cfg, deadline: e.target.value })} /></label>
      </div>
      <label>Intro text<textarea rows={2} value={cfg.intro} onChange={(e) => setCfg({ ...cfg, intro: e.target.value })} /></label>
      <div className="form-grid">
        <label>Courses (one per line)<textarea rows={4} value={courses} onChange={(e) => setCourses(e.target.value)} /></label>
        <label>Class levels (one per line)<textarea rows={4} value={levels} onChange={(e) => setLevels(e.target.value)} /></label>
      </div>
      <div className="row-actions">
        <button className="btn btn-primary">Save form settings</button>
        {notice && <span className="notice">{notice}</span>}
      </div>
    </form>
  );
}
