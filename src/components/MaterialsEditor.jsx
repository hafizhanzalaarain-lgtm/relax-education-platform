import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { uploadFile, openFile, kindFromFile } from '../lib/storage.js';

// Upload and manage study materials (PDF, video, audio, documents, images) per course.
export default function MaterialsEditor() {
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState('');
  const [items, setItems] = useState([]);
  const [title, setTitle] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    supabase.from('courses').select('id, title').order('title').then(({ data }) => {
      setCourses(data ?? []);
      if (data?.length) setCourseId(data[0].id);
    });
  }, []);

  async function load() {
    if (!courseId) return;
    const { data, error } = await supabase.from('materials').select('*').eq('course_id', courseId).order('position');
    if (error) return setNotice(error.message);
    setItems(data ?? []);
  }

  useEffect(() => { load(); }, [courseId]);

  async function upload(e) {
    e.preventDefault();
    if (!file) return setNotice('Choose a file first.');
    setBusy(true);
    setNotice('Uploading...');
    try {
      const path = await uploadFile('materials', courseId, file);
      const { data: auth } = await supabase.auth.getUser();
      const { error } = await supabase.from('materials').insert({
        course_id: courseId,
        title: title || file.name,
        kind: kindFromFile(file),
        file_url: path,
        position: items.length + 1,
        created_by: auth.user.id,
      });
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

  return (
    <div className="section-stack">
      <div className="card form-card">
        <div className="form">
          <label>Course
            <select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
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
          <div className="form-actions"><button className="btn btn-primary" disabled={busy || !courseId}>{busy ? 'Uploading...' : 'Upload'}</button></div>
        </form>

        <div className="card form-card">
          <h3>Materials ({items.length})</h3>
          <ul className="list">
            {items.map((m) => (
              <li key={m.id} className="row-item">
                <span>{m.title} <span className="muted small">· {m.kind}</span></span>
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
