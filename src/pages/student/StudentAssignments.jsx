import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { uploadFile, openFile } from '../../lib/storage.js';

// Student assignments: see work from the course and batch, submit a text answer or a file, and read grades.
export default function StudentAssignments() {
  const { session } = useAuth();
  const me = session?.user?.id;
  const [items, setItems] = useState(null);
  const [mine, setMine] = useState({});
  const [active, setActive] = useState(null);
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function load() {
    if (!me) return;
    const [a, s] = await Promise.all([
      supabase.from('assignments').select('id, title, instructions, due_at, max_marks, courses(title)').order('due_at'),
      supabase.from('submissions').select('id, assignment_id, text_answer, file_url, submitted_at, marks, feedback').eq('student_id', me),
    ]);
    if (a.error || s.error) return setNotice((a.error || s.error).message);
    setItems(a.data ?? []);
    setMine(Object.fromEntries((s.data ?? []).map((x) => [x.assignment_id, x])));
  }

  useEffect(() => { load(); }, [me]);

  function pick(a) {
    setActive(a.id);
    const cur = mine[a.id];
    setText(cur?.text_answer ?? '');
    setFile(null);
    setNotice('');
  }

  async function submit(e) {
    e.preventDefault();
    const a = items.find((x) => x.id === active);
    const cur = mine[active];
    if (cur?.marks != null) return setNotice('This work is already graded and cannot be changed.');
    if (!text.trim() && !file && !cur?.file_url) return setNotice('Write an answer or attach a file.');
    setBusy(true);
    try {
      let fileUrl = cur?.file_url ?? null;
      if (file) {
        if (file.size > 25 * 1024 * 1024) throw new Error('File is larger than 25 MB.');
        fileUrl = await uploadFile('submissions', `${me}/${a.id}`, file);
      }
      const { error } = await supabase.from('submissions').upsert({
        assignment_id: a.id, student_id: me, text_answer: text.trim() || null, file_url: fileUrl,
        submitted_at: new Date().toISOString(),
      }, { onConflict: 'assignment_id,student_id' });
      if (error) throw error;
      setNotice('Submitted.');
      setActive(null);
      load();
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function openMine(path) {
    try { await openFile('submissions', path); } catch (err) { setNotice(err.message); }
  }

  if (!items) return <p className="muted">Loading assignments…</p>;

  return (
    <section className="section-stack">
      <h2 className="page-title">Assignments</h2>
      {items.length === 0 && <p className="muted">No assignments yet.</p>}
      <div className="ad-row ad-row-2">
        {items.map((a) => {
          const s = mine[a.id];
          const overdue = a.due_at && new Date(a.due_at) < new Date() && !s;
          return (
            <div key={a.id} className="card2">
              <div className="cert-title">{a.title}</div>
              <div className="muted small">{a.courses?.title} · {a.due_at ? `Due ${new Date(a.due_at).toLocaleString()}` : 'No due date'} {overdue ? '· overdue' : ''}</div>
              <p className="small" style={{ whiteSpace: 'pre-wrap' }}>{a.instructions}</p>
              <div className="small">
                {!s && 'Not submitted'}
                {s && s.marks == null && 'Submitted. Waiting for grading.'}
                {s && s.marks != null && <>Score <strong>{s.marks}</strong> / {a.max_marks}{s.feedback ? <> · Feedback: {s.feedback}</> : null}</>}
              </div>
              {s?.file_url && <button className="btn btn-ghost btn-sm" onClick={() => openMine(s.file_url)}>Open my file</button>}
              {(!s || s.marks == null) && <div className="row-actions"><button className="btn btn-primary btn-sm" onClick={() => pick(a)}>{s ? 'Edit submission' : 'Submit'}</button></div>}
              {active === a.id && (
                <form className="form" onSubmit={submit} style={{ marginTop: 10 }}>
                  <label>Your answer<textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} maxLength={20000} /></label>
                  <label>Attach a file (up to 25 MB)<input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
                  <div className="form-actions"><button className="btn btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button></div>
                </form>
              )}
            </div>
          );
        })}
      </div>
      {notice && <p className="notice">{notice}</p>}
    </section>
  );
}
