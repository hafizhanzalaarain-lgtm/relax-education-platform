import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';

// Batches inside one course: create, set teacher and status, add or remove students, delete.
// The database enforces one batch per student per course and the batch capacity.
export default function BatchesManager({ course }) {
  const [batches, setBatches] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [members, setMembers] = useState([]);
  const [addStudent, setAddStudent] = useState('');
  const [form, setForm] = useState({ name: '', teacher_id: '', capacity: 25, starts_on: '', ends_on: '', status: 'upcoming' });
  const [notice, setNotice] = useState('');

  async function load() {
    const [b, t, s] = await Promise.all([
      supabase.from('batches').select('*').eq('course_id', course.id).order('created_at'),
      supabase.from('profiles').select('id, full_name').eq('role', 'teacher').order('full_name'),
      supabase.from('profiles').select('id, full_name').eq('role', 'student').order('full_name'),
    ]);
    if (b.error) setNotice(b.error.message);
    setBatches(b.data ?? []);
    setTeachers(t.data ?? []);
    setStudents(s.data ?? []);
  }

  useEffect(() => { load(); setOpenId(null); }, [course.id]);

  async function loadMembers(batchId) {
    const { data, error } = await supabase.from('batch_enrollments')
      .select('student_id, profiles(full_name)').eq('batch_id', batchId);
    if (error) setNotice(error.message);
    setMembers(data ?? []);
  }

  function toggle(batchId) {
    if (openId === batchId) { setOpenId(null); return; }
    setOpenId(batchId);
    setAddStudent('');
    loadMembers(batchId);
  }

  async function createBatch(e) {
    e.preventDefault();
    const { error } = await supabase.from('batches').insert({
      course_id: course.id,
      name: form.name.trim(),
      teacher_id: form.teacher_id || null,
      capacity: Number(form.capacity) || 25,
      starts_on: form.starts_on || null,
      ends_on: form.ends_on || null,
      status: form.status,
    });
    if (error) return setNotice(error.message);
    setNotice('Batch created.');
    setForm({ name: '', teacher_id: '', capacity: 25, starts_on: '', ends_on: '', status: 'upcoming' });
    load();
  }

  async function updateBatch(b, patch) {
    const { error } = await supabase.from('batches').update(patch).eq('id', b.id);
    setNotice(error ? error.message : 'Batch updated.');
    load();
  }

  async function deleteBatch(b) {
    if (!window.confirm(`Delete ${b.name}? Its students will be removed from this batch.`)) return;
    const { error } = await supabase.from('batches').delete().eq('id', b.id);
    setNotice(error ? error.message : 'Batch deleted.');
    if (openId === b.id) setOpenId(null);
    load();
  }

  async function enrol(batchId) {
    if (!addStudent) return;
    const { error } = await supabase.from('batch_enrollments').insert({ batch_id: batchId, student_id: addStudent });
    setNotice(error ? error.message : 'Student added to batch.');
    setAddStudent('');
    loadMembers(batchId);
  }

  async function unenrol(batchId, studentId) {
    const { error } = await supabase.from('batch_enrollments').delete().eq('batch_id', batchId).eq('student_id', studentId);
    setNotice(error ? error.message : 'Student removed from batch.');
    loadMembers(batchId);
  }

  const memberIds = new Set(members.map((m) => m.student_id));

  return (
    <div className="batches">
      <h4>Batches for {course.title}</h4>

      <form className="form-grid" onSubmit={createBatch}>
        <label>Batch name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Batch 1" /></label>
        <label>Teacher
          <select value={form.teacher_id} onChange={(e) => setForm({ ...form, teacher_id: e.target.value })}>
            <option value="">Unassigned</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name || 'No name'}</option>)}
          </select>
        </label>
        <label>Capacity<input type="number" min="1" max="500" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} /></label>
        <label>Starts on<input type="date" value={form.starts_on} onChange={(e) => setForm({ ...form, starts_on: e.target.value })} /></label>
        <label>Ends on<input type="date" value={form.ends_on} onChange={(e) => setForm({ ...form, ends_on: e.target.value })} /></label>
        <label>Status
          <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="upcoming">Upcoming</option><option value="active">Active</option>
            <option value="completed">Completed</option><option value="archived">Archived</option>
          </select>
        </label>
        <button className="btn btn-primary">Add batch</button>
      </form>

      <ul className="list">
        {batches.length === 0 && <li className="muted">No batches yet. Add the first batch above.</li>}
        {batches.map((b) => (
          <li key={b.id} className="batch-row">
            <div className="row-actions">
              <strong>{b.name}</strong>
              <select value={b.teacher_id || ''} onChange={(e) => updateBatch(b, { teacher_id: e.target.value || null })} aria-label={`Teacher for ${b.name}`}>
                <option value="">Unassigned</option>
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name || 'No name'}</option>)}
              </select>
              <select value={b.status} onChange={(e) => updateBatch(b, { status: e.target.value })} aria-label={`Status for ${b.name}`}>
                <option value="upcoming">Upcoming</option><option value="active">Active</option>
                <option value="completed">Completed</option><option value="archived">Archived</option>
              </select>
              <span className="muted small">capacity {b.capacity}</span>
              <button className="btn btn-ghost btn-sm" onClick={() => toggle(b.id)}>{openId === b.id ? 'Hide students' : 'Students'}</button>
              <button className="btn btn-ghost btn-sm" onClick={() => deleteBatch(b)}>Delete</button>
            </div>

            {openId === b.id && (
              <div className="batch-students">
                <div className="row-actions">
                  <select value={addStudent} onChange={(e) => setAddStudent(e.target.value)} aria-label="Choose student">
                    <option value="">Choose a student</option>
                    {students.filter((s) => !memberIds.has(s.id)).map((s) => <option key={s.id} value={s.id}>{s.full_name || 'No name'}</option>)}
                  </select>
                  <button className="btn btn-primary btn-sm" onClick={() => enrol(b.id)} disabled={!addStudent}>Add to batch</button>
                  <span className="muted small">{members.length} of {b.capacity} seats used</span>
                </div>
                <ul className="list">
                  {members.length === 0 && <li className="muted">No students in this batch yet.</li>}
                  {members.map((m) => (
                    <li key={m.student_id} className="row-item">
                      <span>{m.profiles?.full_name || 'No name'}</span>
                      <button className="btn btn-ghost btn-sm" onClick={() => unenrol(b.id, m.student_id)}>Remove</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </li>
        ))}
      </ul>
      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}
