import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';

// Student profile (name, @username, email) and attendance for classes in the student's batches.
export default function StudentProfile() {
  const { session } = useAuth();
  const me = session?.user?.id;
  const [profile, setProfile] = useState(null);
  const [name, setName] = useState('');
  const [rows, setRows] = useState(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!me) return;
    supabase.from('profiles').select('full_name, username, role').eq('id', me).maybeSingle().then(({ data }) => {
      setProfile(data);
      setName(data?.full_name ?? '');
    });
    loadAttendance();
  }, [me]);

  async function loadAttendance() {
    const { data: mine, error: e1 } = await supabase.from('batch_enrollments').select('batch_id').eq('student_id', me);
    if (e1) return setNotice(e1.message);
    const ids = (mine ?? []).map((m) => m.batch_id);
    if (!ids.length) return setRows([]);
    const { data: classes, error: e2 } = await supabase.from('classes')
      .select('id, title, starts_at, status, batches(name)').in('batch_id', ids)
      .lte('starts_at', new Date().toISOString()).order('starts_at', { ascending: false }).limit(200);
    if (e2) return setNotice(e2.message);
    const { data: att } = await supabase.from('class_attendance').select('class_id, joined_at').eq('student_id', me);
    const attended = new Map((att ?? []).map((a) => [a.class_id, a.joined_at]));
    setRows((classes ?? []).map((c) => ({ ...c, attended: attended.has(c.id) })));
  }

  async function saveName(e) {
    e.preventDefault();
    const { error } = await supabase.from('profiles').update({ full_name: name.trim() }).eq('id', me);
    setNotice(error ? error.message : 'Name saved.');
  }

  const attendedCount = rows ? rows.filter((r) => r.attended).length : 0;

  return (
    <section className="section-stack">
      <h2 className="page-title">My profile</h2>
      <div className="card2">
        <form className="form" onSubmit={saveName}>
          <label>Full name<input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} /></label>
          <div className="muted small">Username: @{profile?.username || '—'} · Email: {session?.user?.email}</div>
          <div className="form-actions"><button className="btn btn-primary">Save name</button></div>
        </form>
      </div>

      <div className="card2">
        <div className="card2-head"><h3>Attendance</h3>{rows && <span className="muted small">Attended {attendedCount} of {rows.length} past classes</span>}</div>
        {!rows && <p className="muted">Loading…</p>}
        <ul className="list">
          {rows?.map((r) => (
            <li key={r.id} className="batch-row">
              <span>{r.title} <span className="muted small">· {r.batches?.name} · {new Date(r.starts_at).toLocaleString()}</span></span>
              <span className={r.attended ? 'chip-ok' : 'muted small'}>{r.attended ? 'Present' : 'Absent'}</span>
            </li>
          ))}
          {rows && rows.length === 0 && <li className="muted">No past classes yet.</li>}
        </ul>
      </div>
      {notice && <p className="notice">{notice}</p>}
    </section>
  );
}
