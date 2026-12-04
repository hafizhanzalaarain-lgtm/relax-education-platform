import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';

// Meeting controls for in-house live classes. Limits are saved in settings and read by the classroom.
// Current media mode is a direct peer-to-peer mesh, which is fine for small classes.
// For large classes a media server (SFU) on a VPS is needed; see the note at the bottom.
const DEFAULTS = { max_participants: 12, max_duration_minutes: 120, camera_default: true, host_roles: ['super_admin', 'admin', 'teacher'] };

export default function MeetingServersSection() {
  const [settings, setSettings] = useState(DEFAULTS);
  const [classes, setClasses] = useState([]);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    supabase.from('settings').select('value').eq('key', 'meeting').maybeSingle()
      .then(({ data }) => data?.value && setSettings({ ...DEFAULTS, ...data.value }));
    loadClasses();
  }, []);

  async function loadClasses() {
    const { data } = await supabase
      .from('classes')
      .select('id, title, status, starts_at, room_id, class_attendance(count)')
      .order('starts_at', { ascending: false })
      .limit(30);
    setClasses(data ?? []);
  }

  async function save() {
    const { error } = await supabase.from('settings')
      .upsert({ key: 'meeting', value: settings, updated_at: new Date().toISOString() });
    setNotice(error ? error.message : 'Meeting settings saved.');
  }

  async function endClass(c) {
    if (!window.confirm(`End "${c.title}" now? Students will no longer be able to join.`)) return;
    const { error } = await supabase.from('classes').update({ status: 'ended' }).eq('id', c.id);
    setNotice(error ? error.message : 'Class ended.');
    loadClasses();
  }

  return (
    <div className="section-stack">
      <div className="card form-card form">
        <h3>Meeting limits</h3>
        <div className="form-grid">
          <label>Max participants per class
            <input type="number" min="2" max="50" value={settings.max_participants}
              onChange={(e) => setSettings({ ...settings, max_participants: Number(e.target.value) })} />
          </label>
          <label>Max duration (minutes)
            <input type="number" min="15" max="480" value={settings.max_duration_minutes}
              onChange={(e) => setSettings({ ...settings, max_duration_minutes: Number(e.target.value) })} />
          </label>
        </div>
        <label className="row-actions">
          <input type="checkbox" checked={settings.camera_default}
            onChange={(e) => setSettings({ ...settings, camera_default: e.target.checked })} />
          Students join with camera on by default
        </label>
        <p className="muted small">Host: the teacher or admin who starts the class. They admit, mute, and remove participants. Students join only after admission.</p>
        <button className="btn btn-primary" onClick={save}>Save meeting settings</button>
      </div>

      <div className="card form-card">
        <h3>Classes</h3>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Class</th><th>Starts</th><th>Status</th><th>Attendance</th><th></th></tr></thead>
            <tbody>
              {classes.map((c) => (
                <tr key={c.id}>
                  <td>{c.title}</td>
                  <td>{new Date(c.starts_at).toLocaleString()}</td>
                  <td>{c.status}</td>
                  <td>{c.class_attendance?.[0]?.count ?? 0}</td>
                  <td className="row-actions">
                    {c.status !== 'ended' && <button className="btn btn-ghost btn-sm" onClick={() => endClass(c)}>End class</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p className="muted small">
        Note: the current classroom sends video directly between browsers. That works well for small groups.
        For larger classes, a media server (SFU such as mediasoup) on a VPS and a TURN server are needed for reliable video.
        Until then, the max participants setting is saved here and enforced once the classroom admission reads it.
      </p>
      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}
