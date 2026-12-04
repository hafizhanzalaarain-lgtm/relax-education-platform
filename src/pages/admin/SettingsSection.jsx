import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';

// Super Admin only. Teacher panel, module switches and branding. Stored in the `settings` table.
const MODULES = [
  { key: 'courses', label: 'Courses and enrollment', note: 'Public course list and student enrollment' },
  { key: 'materials', label: 'Study materials', note: 'Uploads and downloads for students' },
  { key: 'assessments', label: 'Assignments and quizzes', note: 'Assignments, quizzes and grading' },
  { key: 'live_classes', label: 'Live classes', note: 'Scheduling and meetings (Phase 2)' },
  { key: 'certificates', label: 'Certificates', note: 'Templates and issuing (Phase 2)' },
  { key: 'cms', label: 'Website CMS', note: 'Editable public pages (Phase 2)' },
  { key: 'payments', label: 'Payments', note: 'Paid courses and invoices (Phase 3)' },
  { key: 'notifications', label: 'Notifications', note: 'In-app and email alerts (Phase 3)' },
];

const DEFAULT_MODULES = {
  courses: true, materials: true, assessments: true, live_classes: true,
  certificates: true, cms: true, payments: false, notifications: true,
};

const DEFAULT_BRANDING = { site_name: "Let's English", tagline: 'Speak English with confidence', primary_color: '#3b2fd6', accent_color: '#f5b942', logo_url: '' };

export default function SettingsSection() {
  const [teacherOn, setTeacherOn] = useState(null);
  const [modules, setModules] = useState(DEFAULT_MODULES);
  const [branding, setBranding] = useState(DEFAULT_BRANDING);
  const [notice, setNotice] = useState('');

  async function load() {
    const { data, error } = await supabase.from('settings').select('key, value');
    if (error) return setNotice(error.message);
    const map = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
    setTeacherOn(map.teacher_panel_enabled === true);
    setModules({ ...DEFAULT_MODULES, ...(map.modules || {}) });
    setBranding({ ...DEFAULT_BRANDING, ...(map.branding || {}) });
  }

  useEffect(() => { load(); }, []);

  async function save(key, value, message) {
    const { error } = await supabase.from('settings')
      .upsert({ key, value, updated_at: new Date().toISOString() });
    setNotice(error ? error.message : message);
    return !error;
  }

  async function toggleTeacher() {
    const next = !teacherOn;
    if (await save('teacher_panel_enabled', next, next ? 'Teacher panel is ON.' : 'Teacher panel is OFF. Admins handle teacher work.')) {
      setTeacherOn(next);
    }
  }

  async function toggleModule(key) {
    const next = { ...modules, [key]: !modules[key] };
    if (await save('modules', next, 'Module setting saved.')) setModules(next);
  }

  async function saveBranding(e) {
    e.preventDefault();
    await save('branding', branding, 'Branding saved. Public pages will use it once the CMS phase is live.');
  }

  return (
    <div className="section-stack">
      <div className="card form-card">
        <h3>Teacher panel</h3>
        <p className="muted">When this is off, teachers cannot manage content. Admins do their work instead.</p>
        <div className="toggle-row">
          <span>{teacherOn === null ? 'Loading...' : teacherOn ? 'Enabled' : 'Disabled'}</span>
          <button className={`btn ${teacherOn ? 'btn-ghost' : 'btn-primary'}`} onClick={toggleTeacher} disabled={teacherOn === null}>
            {teacherOn ? 'Turn off' : 'Turn on'}
          </button>
        </div>
      </div>

      <div className="card form-card">
        <h3>Modules</h3>
        <p className="muted">Switch whole features on or off for the academy.</p>
        <ul className="switch-list">
          {MODULES.map((m) => (
            <li key={m.key} className="toggle-row">
              <span><strong>{m.label}</strong><br /><span className="muted small">{m.note}</span></span>
              <button className={`switch ${modules[m.key] ? 'on' : ''}`} onClick={() => toggleModule(m.key)} aria-label={`Toggle ${m.label}`}>
                <span />
              </button>
            </li>
          ))}
        </ul>
        <p className="muted small">Module switches are saved now. Routes will be hidden per module as each phase is built.</p>
      </div>

      <form className="card form form-card" onSubmit={saveBranding}>
        <h3>Branding</h3>
        <div className="form-grid">
          <label>Site name<input value={branding.site_name} onChange={(e) => setBranding({ ...branding, site_name: e.target.value })} required /></label>
          <label>Tagline<input value={branding.tagline} onChange={(e) => setBranding({ ...branding, tagline: e.target.value })} /></label>
          <label>Primary color<input type="color" value={branding.primary_color} onChange={(e) => setBranding({ ...branding, primary_color: e.target.value })} /></label>
          <label>Accent color<input type="color" value={branding.accent_color} onChange={(e) => setBranding({ ...branding, accent_color: e.target.value })} /></label>
          <label style={{ gridColumn: '1 / -1' }}>Logo URL<input placeholder="https://..." value={branding.logo_url} onChange={(e) => setBranding({ ...branding, logo_url: e.target.value })} /></label>
        </div>
        <div className="form-actions"><button className="btn btn-primary">Save branding</button></div>
      </form>

      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}

export { MODULES };
