import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';
import { uploadFile, openFile, kindFromFile } from '../lib/storage.js';

// Upload and manage study materials. Each material goes to the whole course, one batch, or one student.
// mode="admin": every course and batch. mode="teacher": only the teacher's own batches.
export default function MaterialsEditor({ mode = 'admin' }) {
  const { session } = useAuth();
  const me = session?.user?.id;
  const [batches, setBatches] = useState([]);
  const [courses, setCourses] = useState([]);
  const [target, setTarget] = useState('');        // "course:<id>" or "batch:<id>"
  const [studentId, setStudentId] = useState('');  // "" = all students of the batch
  const [batchStudents, setBatchStudents] = useState([]);
  const [items, setItems] = useState([]);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const selectedBatch = useMemo(() => {
    if (!target.startsWith('batch:')) return null;
    return batches.find((b) => b.id === target.slice(6)) || null;
  }, [target, batches]);

  useEffect(() => {
    (async () => {
      let bq = supabase.from('batches').select('id, name, course_id, teacher_id, courses(title)').order('name');
      if (mode === 'teacher') bq = bq.eq('teacher_id', me);
      const { data: bs, error: e1 } = await bq;
      if (e1) return setNotice(e1.message);
      setBatches(bs ?? []);
      if (mode === 'admin') {
        const { data: cs } = await supabase.from('courses').select('id, title').order('title');
        setCourses(cs ?? []);
      }
      const first = bs?.[0] ? `batch:${bs[0].id}` : (mode === 'admin' ? '' : '');
      setTarget((cur) => cur || first);
    })();
  }, [mode, me]);

  useEffect(() => {
    setStudentId('');
    if (!selectedBatch) return setBatchStudents([]);
    supabase.from('batch_enrollments').select('student_id, profiles(full_name)').eq('batch_id', selectedBatch.id)
      .then(({ data }) => setBatchStudents(data ?? []));
  }, [selectedBatch]);

  async function load() {
    if (!target) return setItems([]);
    let q = supabase.from('materials').select('*, batches(name), profiles!materials_student_id_fkey(full_name)').order('position');
    if (target.startsWith('batch:')) q = q.eq('batch_id', target.slice(6));
    else q = q.eq('course_id', target.slice(7)).eq('audience', 'course');
    const { data, error } = await q;
    if (error) return setNotice(error.message);
    setItems(data ?? []);
  }

  useEffect(() => { load(); }, [target]);

  function audienceLabel(m) {
    if (m.audience === 'course') return 'Whole course';
    if (m.audience === 'batch') return `Batch ${m.batches?.name || ''}`;
    return `Student ${m.profiles?.full_name || ''}`;
  }

  async function upload(e) {
    e.preventDefault();
    if (!file) return setNotice('Choose a file first.');
    setBusy(true);
    setNotice('Uploading...');
    try {
      const { data: auth } = await supabase.auth.getUser();
      const row = { title: title || file.name, kind: kindFromFile(file), position: items.length + 1, created_by: auth.user.id };
      let courseId;
      if (target.startsWith('batch:')) {
        if (!selectedBatch) throw new Error('Choose a batch.');
        courseId = selectedBatch.course_id;
        row.course_id = courseId;
        row.batch_id = selectedBatch.id;
        row.audience = studentId ? 'student' : 'batch';
        row.student_id = studentId || null;
      } else {
        courseId = target.slice(7);
        if (!courseId) throw new Error('Choose a course or batch.');
        row.course_id = courseId;
        row.audience = 'course';
      }
      row.file_url = await uploadFile('materials', courseId, file);
      const { error } = await supabase.from('materials').insert(row);
      if (error) throw error;
      setTitle('');
      setFile(null);
      e.target.reset();
      setNotice('Material uploaded.');
      load();
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(m) {
    if (!window.confirm(`Delete "${m.title}"?`)) return;
    const { error: storageError } = await supabase.storage.from('materials').remove([m.file_url]);
    if (storageError) return setNotice(storageError.message);
    const { error } = await supabase.from('materials').delete().eq('id', m.id);
    setNotice(error ? error.message : 'Material deleted.');
    load();
  }

  async function open(m) {
    try {
      await openFile('materials', m.file_url);
    } catch (err) {
      setNotice(err.message);
    }
  }

  const noTargets = batches.length === 0 && courses.length === 0;

  return (
    <div className="section-stack">
      <div className="card form-card">
        <div className="form">
          <label>Send to
            <select value={target} onChange={(e) => setTarget(e.target.value)} disabled={noTargets}>
              {noTargets && <option value="">No batches yet</option>}
              {mode === 'admin' && courses.length > 0 && <optgroup label="Whole course">
                {courses.map((c) => <option key={c.id} value={`course:${c.id}`}>All students of {c.title}</option>)}
              </optgroup>}
              <optgroup label="Batches">
                {batches.map((b) => <option key={b.id} value={`batch:${b.id}`}>{b.courses?.title} · {b.name}</option>)}
              </optgroup>
            </select>
          </label>
          {selectedBatch && (
            <label>Student
              <select value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                <option value="">Everyone in this batch</option>
                {batchStudents.map((s) => <option key={s.student_id} value={s.student_id}>{s.profiles?.full_name || 'Student'}</option>)}
              </select>
            </label>
          )}
        </div>
      </div>

      <div className="grid-2">
        <form className="card form form-card" onSubmit={upload}>
          <h3>Upload material</h3>
          <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Unit 1 notes" /></label>
          <label>File
            <input type="file" accept=".pdf,.mp4,.webm,.mp3,.wav,.m4a,.png,.jpg,.jpeg,.docx,.pptx,.doc"
              onChange={(e) => setFile(e.target.files[0] ?? null)} required />
          </label>
          <p className="muted small">Up to 100 MB. PDF, video, audio, Word, PowerPoint and images.</p>
          <div className="form-actions"><button className="btn btn-primary" disabled={busy || !target}>{busy ? 'Uploading...' : 'Upload'}</button></div>
        </form>

        <div className="card form-card">
          <h3>Materials ({items.length})</h3>
          <ul className="list">
            {items.map((m) => (
              <li key={m.id} className="row-item">
                <span>{m.title} <span className="muted small">· {m.kind} · {audienceLabel(m)}</span></span>
                <span style={{ display: 'flex', gap: 6 }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => open(m)}>Open</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => remove(m)}>Delete</button>
                </span>
              </li>
            ))}
            {!items.length && <li>No materials yet.</li>}
          </ul>
        </div>
      </div>

      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}
