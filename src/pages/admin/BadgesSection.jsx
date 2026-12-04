import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';

// Badge system: create badges, then award them to students. Students see their badges on their dashboard.
export default function BadgesSection() {
  const [badges, setBadges] = useState([]);
  const [students, setStudents] = useState([]);
  const [awards, setAwards] = useState([]);
  const [form, setForm] = useState({ name: '', description: '', icon: '🏅', color: '#7C3AED' });
  const [award, setAward] = useState({ badge_id: '', student_id: '' });
  const [notice, setNotice] = useState('');

  async function load() {
    const [b, s, a] = await Promise.all([
      supabase.from('badges').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, full_name').eq('role', 'student').eq('is_active', true).order('full_name'),
      supabase.from('student_badges').select('badge_id, student_id, awarded_at, badges(name, icon), profiles!student_badges_student_id_fkey(full_name)')
        .order('awarded_at', { ascending: false }).limit(200),
    ]);
    const failed = b.error || s.error || a.error;
    if (failed) return setNotice(failed.message);
    setBadges(b.data ?? []);
    setStudents(s.data ?? []);
    setAwards(a.data ?? []);
    setAward((cur) => ({ badge_id: cur.badge_id || b.data?.[0]?.id || '', student_id: cur.student_id || s.data?.[0]?.id || '' }));
  }

  useEffect(() => { load(); }, []);

  async function createBadge(e) {
    e.preventDefault();
    const { error } = await supabase.from('badges').insert({ ...form, name: form.name.trim(), description: form.description.trim() });
    setNotice(error ? error.message : 'Badge created.');
    if (!error) setForm({ name: '', description: '', icon: '🏅', color: '#7C3AED' });
    load();
  }

  async function deleteBadge(b) {
    if (!window.confirm(`Delete the badge "${b.name}" and remove it from every student?`)) return;
    const { error } = await supabase.from('badges').delete().eq('id', b.id);
    setNotice(error ? error.message : 'Badge deleted.');
    load();
  }

  async function awardBadge(e) {
    e.preventDefault();
    if (!award.badge_id || !award.student_id) return setNotice('Choose a badge and a student.');
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase.from('student_badges').upsert({
      badge_id: award.badge_id, student_id: award.student_id, awarded_by: auth.user.id,
    }, { onConflict: 'badge_id,student_id', ignoreDuplicates: true });
    setNotice(error ? error.message : 'Badge awarded.');
    load();
  }

  async function revoke(row) {
    const { error } = await supabase.from('student_badges').delete().eq('badge_id', row.badge_id).eq('student_id', row.student_id);
    setNotice(error ? error.message : 'Badge removed from student.');
    load();
  }

  return (
    <section className="section-stack">
      <form className="card2 form" onSubmit={createBadge}>
        <h3>Create a badge</h3>
        <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} maxLength={80} /></label>
        <label>What it is for<input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={300} /></label>
        <div className="form-row">
          <label>Icon (emoji)<input value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} maxLength={4} /></label>
          <label>Colour<input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} /></label>
        </div>
        <div className="form-actions"><button className="btn btn-primary">Create badge</button></div>
      </form>

      <div className="badge-grid">
        {badges.map((b) => (
          <div key={b.id} className="card2 badge-card" style={{ borderTop: `4px solid ${b.color}` }}>
            <div className="badge-icon" style={{ background: b.color }}>{b.icon}</div>
            <strong>{b.name}</strong>
            <div className="muted small">{b.description}</div>
            <div className="muted small">Awarded to {awards.filter((a) => a.badge_id === b.id).length} student(s)</div>
            <button className="btn btn-ghost btn-sm" onClick={() => deleteBadge(b)}>Delete</button>
          </div>
        ))}
        {!badges.length && <p className="muted">No badges yet.</p>}
      </div>

      <form className="card2 form" onSubmit={awardBadge}>
        <h3>Award a badge to a student</h3>
        <div className="form-row">
          <label>Badge
            <select value={award.badge_id} onChange={(e) => setAward({ ...award, badge_id: e.target.value })}>
              {badges.map((b) => <option key={b.id} value={b.id}>{b.icon} {b.name}</option>)}
            </select>
          </label>
          <label>Student
            <select value={award.student_id} onChange={(e) => setAward({ ...award, student_id: e.target.value })}>
              {students.map((s) => <option key={s.id} value={s.id}>{s.full_name || 'Student'}</option>)}
            </select>
          </label>
        </div>
        <div className="form-actions"><button className="btn btn-primary" disabled={!badges.length || !students.length}>Award</button></div>
      </form>

      <div className="card2">
        <h3>Awarded badges</h3>
        <ul className="list">
          {awards.map((a) => (
            <li key={`${a.badge_id}-${a.student_id}`} className="batch-row">
              <span>{a.badges?.icon} <strong>{a.badges?.name}</strong> → {a.profiles?.full_name || 'Student'} <span className="muted small">{new Date(a.awarded_at).toLocaleDateString()}</span></span>
              <button className="btn btn-ghost btn-sm" onClick={() => revoke(a)}>Remove</button>
            </li>
          ))}
          {!awards.length && <li className="muted">No badges awarded yet.</li>}
        </ul>
      </div>
      {notice && <p className="notice">{notice}</p>}
    </section>
  );
}
