import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { HOMEPAGE_DEFAULTS, loadHomepage } from '../../lib/homepage.js';

// Edit the public homepage text. Changes are saved to settings and go live immediately.
export default function CmsSection() {
  const [form, setForm] = useState(null);
  const [notice, setNotice] = useState('');
  const [previewKey, setPreviewKey] = useState(0);

  useEffect(() => { loadHomepage().then(setForm); }, []);

  if (!form) return <p>Loading...</p>;

  const set = (key, value) => setForm({ ...form, [key]: value });
  const setStat = (i, key, value) => set('stats', form.stats.map((s, j) => (j === i ? { ...s, [key]: value } : s)));
  const setStep = (i, key, value) => set('steps', form.steps.map((s, j) => (j === i ? { ...s, [key]: value } : s)));

  async function save() {
    const { error } = await supabase.from('settings')
      .upsert({ key: 'homepage', value: form, updated_at: new Date().toISOString() });
    setNotice(error ? error.message : 'Homepage saved. It is live now.');
  }

  async function resetDefaults() {
    if (!window.confirm('Reset homepage text to the original wording?')) return;
    setForm(HOMEPAGE_DEFAULTS);
    const { error } = await supabase.from('settings')
      .upsert({ key: 'homepage', value: HOMEPAGE_DEFAULTS, updated_at: new Date().toISOString() });
    setNotice(error ? error.message : 'Reset to the original wording.');
  }

  return (
    <div className="section-stack">
      <div className="card form-card form">
        <h3>Hero</h3>
        <label>Badge<input value={form.badge} onChange={(e) => set('badge', e.target.value)} /></label>
        <label>Title<input value={form.title} onChange={(e) => set('title', e.target.value)} /></label>
        <label>Lead text<textarea rows={3} value={form.lead} onChange={(e) => set('lead', e.target.value)} /></label>
        <label>Primary button<input value={form.primaryText} onChange={(e) => set('primaryText', e.target.value)} /></label>
        <label>Secondary button<input value={form.secondaryText} onChange={(e) => set('secondaryText', e.target.value)} /></label>
      </div>

      <div className="card form-card form">
        <h3>Statistics</h3>
        {form.stats.map((s, i) => (
          <div key={i} className="form-grid">
            <label>Value<input value={s.value} onChange={(e) => setStat(i, 'value', e.target.value)} /></label>
            <label>Label<input value={s.label} onChange={(e) => setStat(i, 'label', e.target.value)} /></label>
          </div>
        ))}
      </div>

      <div className="card form-card form">
        <h3>How it works</h3>
        {form.steps.map((s, i) => (
          <div key={i} className="form-grid">
            <label>Step {i + 1} title<input value={s.title} onChange={(e) => setStep(i, 'title', e.target.value)} /></label>
            <label>Step {i + 1} text<input value={s.text} onChange={(e) => setStep(i, 'text', e.target.value)} /></label>
          </div>
        ))}
      </div>

      <div className="form-actions">
        <button className="btn btn-ghost" onClick={resetDefaults}>Reset to original</button>
        <button className="btn btn-primary" onClick={save}>Save homepage</button>
      </div>
      {notice && <p className="notice">{notice}</p>}

      <div className="card form-card">
        <div className="toolbar">
          <h3>Live preview (the real homepage)</h3>
          <button className="btn btn-ghost btn-sm" onClick={() => setPreviewKey((k) => k + 1)}>Refresh preview</button>
        </div>
        <p className="muted small">This is the exact public homepage. Save first, then refresh to see the change.</p>
        <iframe key={previewKey} src="/" title="Homepage preview" style={{ width: '100%', height: 640, border: '1px solid #ddd', borderRadius: 12 }} />
      </div>
    </div>
  );
}
