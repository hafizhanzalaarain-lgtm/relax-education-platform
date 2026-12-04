import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';
import { uploadFile } from '../lib/storage.js';

const STAFF = ['super_admin', 'admin', 'teacher'];

// Speaking practice. Students record and submit; teachers listen, score and give pronunciation feedback.
export default function Speaking() {
  const { profile, session } = useAuth();
  const isStaff = STAFF.includes(profile?.role);
  const [notice, setNotice] = useState('');
  return (
    <section className="container section">
      <div className="section-head">
        <span className="pill">Spoken English</span>
        <h2>Speaking practice</h2>
      </div>
      {notice && <p className="notice">{notice}</p>}
      {isStaff ? <StaffView setNotice={setNotice} /> : <StudentView userId={session?.user?.id} setNotice={setNotice} />}
    </section>
  );
}

// Record from the microphone in the browser. Produces a webm audio file.
function Recorder({ onDone }) {
  const [recording, setRecording] = useState(false);
  const [preview, setPreview] = useState('');
  const recorder = useRef(null);
  const chunks = useRef([]);
  const blobRef = useRef(null);

  async function start() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    chunks.current = [];
    const rec = new MediaRecorder(stream);
    rec.ondataavailable = (e) => chunks.current.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks.current, { type: 'audio/webm' });
      blobRef.current = blob;
      setPreview(URL.createObjectURL(blob));
      onDone?.(new File([blob], 'recording.webm', { type: 'audio/webm' }));
    };
    rec.start();
    recorder.current = rec;
    setRecording(true);
  }

  function stop() {
    recorder.current?.stop();
    setRecording(false);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="form-actions">
        {!recording
          ? <button type="button" className="btn btn-primary" onClick={start}>Start recording</button>
          : <button type="button" className="btn btn-ghost" onClick={stop}>Stop recording</button>}
      </div>
      {preview && <audio controls src={preview} />}
    </div>
  );
}

function StudentView({ userId, setNotice }) {
  const [tasks, setTasks] = useState([]);
  const [mine, setMine] = useState({});
  const [files, setFiles] = useState({});
  const [busy, setBusy] = useState('');

  async function load() {
    const [t, s] = await Promise.all([
      supabase.from('speaking_tasks').select('id, prompt, model_path, course_id, courses(title)').order('created_at', { ascending: false }),
      supabase.from('speaking_submissions').select('task_id, file_path, score, feedback, submitted_at').eq('student_id', userId),
    ]);
    if (t.error) return setNotice(t.error.message);
    setTasks(t.data ?? []);
    setMine(Object.fromEntries((s.data ?? []).map((x) => [x.task_id, x])));
  }

  useEffect(() => { if (userId) load(); }, [userId]);

  async function submit(task) {
    const file = files[task.id];
    if (!file) return setNotice('Record or choose an audio file first.');
    setBusy(task.id);
    try {
      // Students write only inside their own folder: <student_id>/speaking/<task>/...
      const path = await uploadFile('submissions', `${userId}/speaking/${task.id}`, file);
      const { error } = await supabase.from('speaking_submissions').upsert(
        { task_id: task.id, student_id: userId, file_path: path, submitted_at: new Date().toISOString() },
        { onConflict: 'task_id,student_id' },
      );
      if (error) throw error;
      setNotice('Recording submitted.');
      setFiles({ ...files, [task.id]: null });
      load();
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy('');
    }
  }

  async function listen(path) {
    const { data, error } = await supabase.storage.from('submissions').createSignedUrl(path, 600);
    if (error) return setNotice(error.message);
    window.open(data.signedUrl, '_blank', 'noopener');
  }

  return (
    <div className="section-stack">
      {tasks.map((t) => {
        const sub = mine[t.id];
        const graded = sub?.score != null;
        return (
          <div key={t.id} className="card form-card">
            <div className="row-item">
              <strong>{t.prompt}</strong>
              <span className="muted small">{t.courses?.title}</span>
            </div>
            {sub && (
              <p className="small">
                Your recording: <button className="btn btn-ghost btn-sm" onClick={() => listen(sub.file_path)}>Listen</button>
                {graded
                  ? <> · Score <strong>{sub.score}</strong>{sub.feedback ? ` · Feedback: ${sub.feedback}` : ''}</>
                  : <> · Waiting for teacher feedback</>}
              </p>
            )}
            {!graded && (
              <>
                <Recorder onDone={(file) => setFiles({ ...files, [t.id]: file })} />
                <div className="form-actions">
                  <button className="btn btn-primary btn-sm" disabled={busy === t.id || !files[t.id]} onClick={() => submit(t)}>
                    {busy === t.id ? 'Uploading...' : sub ? 'Replace my recording' : 'Submit recording'}
                  </button>
                </div>
              </>
            )}
          </div>
        );
      })}
      {!tasks.length && <p className="muted">No speaking tasks yet.</p>}
    </div>
  );
}

function StaffView({ setNotice }) {
  const [courses, setCourses] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [form, setForm] = useState({ course_id: '', prompt: '' });
  const [model, setModel] = useState(null);
  const [openTask, setOpenTask] = useState(null);
  const [subs, setSubs] = useState([]);
  const [grades, setGrades] = useState({});

  async function load() {
    const [c, t] = await Promise.all([
      supabase.from('courses').select('id, title').order('title'),
      supabase.from('speaking_tasks').select('id, prompt, model_path, course_id, courses(title)').order('created_at', { ascending: false }),
    ]);
    setCourses(c.data ?? []);
    if (!form.course_id && c.data?.length) setForm((f) => ({ ...f, course_id: c.data[0].id }));
    setTasks(t.data ?? []);
  }

  useEffect(() => { load(); }, []);

  async function createTask(e) {
    e.preventDefault();
    const { data: auth } = await supabase.auth.getUser();
    let modelPath = null;
    try {
      if (model) modelPath = await uploadFile('materials', form.course_id, model);
    } catch (err) {
      return setNotice(err.message);
    }
    const { error } = await supabase.from('speaking_tasks').insert({
      course_id: form.course_id, prompt: form.prompt.trim(), model_path: modelPath, created_by: auth.user.id,
    });
    setNotice(error ? error.message : 'Speaking task created.');
    if (!error) { setForm({ ...form, prompt: '' }); setModel(null); }
    load();
  }

  async function removeTask(t) {
    if (!window.confirm('Delete this task and all its recordings?')) return;
    const { error } = await supabase.from('speaking_tasks').delete().eq('id', t.id);
    setNotice(error ? error.message : 'Task deleted.');
    load();
  }

  async function openSubs(t) {
    setOpenTask(t.id);
    const { data, error } = await supabase.from('speaking_submissions')
      .select('id, file_path, submitted_at, score, feedback, student_id, profiles(full_name)')
      .eq('task_id', t.id).order('submitted_at');
    if (error) return setNotice(error.message);
    setSubs(data ?? []);
  }

  async function listen(path) {
    const { data, error } = await supabase.storage.from('submissions').createSignedUrl(path, 600);
    if (error) return setNotice(error.message);
    window.open(data.signedUrl, '_blank', 'noopener');
  }

  async function grade(s) {
    const g = grades[s.id] || {};
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase.from('speaking_submissions').update({
      score: g.score ?? s.score,
      feedback: g.feedback ?? s.feedback,
      graded_by: auth.user.id,
      graded_at: new Date().toISOString(),
    }).eq('id', s.id);
    setNotice(error ? error.message : 'Feedback saved.');
    openSubs({ id: openTask });
  }

  return (
    <div className="section-stack">
      <form className="card form-card form" onSubmit={createTask}>
        <h3>New speaking task</h3>
        <div className="form-grid">
          <label>Course
            <select value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })}>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
          <label>Prompt<input value={form.prompt} onChange={(e) => setForm({ ...form, prompt: e.target.value })} placeholder="Describe your daily routine in 60 seconds" required /></label>
          <label>Model recording (optional)<input type="file" accept="audio/*" onChange={(e) => setModel(e.target.files[0] ?? null)} /></label>
        </div>
        <div className="form-actions"><button className="btn btn-primary">Create task</button></div>
      </form>

      {tasks.map((t) => (
        <div key={t.id} className="card form-card">
          <div className="row-item">
            <strong>{t.prompt}</strong>
            <span style={{ display: 'flex', gap: 6 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => openSubs(t)}>Recordings</button>
              <button className="btn btn-ghost btn-sm" onClick={() => removeTask(t)}>Delete</button>
            </span>
          </div>
          {openTask === t.id && (
            <table className="table">
              <thead><tr><th>Student</th><th>Submitted</th><th>Listen</th><th>Score</th><th>Feedback</th><th></th></tr></thead>
              <tbody>
                {subs.map((s) => {
                  const g = grades[s.id] || {};
                  return (
                    <tr key={s.id}>
                      <td>{s.profiles?.full_name || 'Student'}</td>
                      <td>{new Date(s.submitted_at).toLocaleString()}</td>
                      <td><button className="btn btn-ghost btn-sm" onClick={() => listen(s.file_path)}>Play</button></td>
                      <td><input type="number" min="0" max="100" style={{ width: 80 }} defaultValue={s.score ?? ''} onChange={(e) => setGrades({ ...grades, [s.id]: { ...g, score: e.target.value } })} /></td>
                      <td><input style={{ minWidth: 220 }} placeholder="Pronunciation feedback" defaultValue={s.feedback ?? ''} onChange={(e) => setGrades({ ...grades, [s.id]: { ...g, feedback: e.target.value } })} /></td>
                      <td><button className="btn btn-ghost btn-sm" onClick={() => grade(s)}>Save</button></td>
                    </tr>
                  );
                })}
                {!subs.length && <tr><td colSpan={6}>No recordings yet.</td></tr>}
              </tbody>
            </table>
          )}
        </div>
      ))}
      {!tasks.length && <p className="muted">No speaking tasks yet.</p>}
    </div>
  );
}
