import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';

// Teacher attendance and student progress for one of their batches.
// Attendance: mark who was present in each class. Progress: attendance, assignment marks, and test scores.
export default function TeacherProgress() {
  const { session } = useAuth();
  const me = session?.user?.id;
  const [batches, setBatches] = useState([]);
  const [batchId, setBatchId] = useState('');
  const [tab, setTab] = useState('attendance');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!me) return;
    supabase.from('batches').select('id, name, course_id, courses(title)').eq('teacher_id', me).order('name').then(({ data, error }) => {
      if (error) return setNotice(error.message);
      setBatches(data ?? []);
      setBatchId((cur) => cur || data?.[0]?.id || '');
    });
  }, [me]);

  const batch = batches.find((b) => b.id === batchId);

  return (
    <section className="section-stack">
      <h2 className="page-title">Attendance and progress</h2>
      <div className="card2 form-row">
        <label>Batch
          <select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
            {!batches.length && <option value="">No batches assigned to you yet</option>}
            {batches.map((b) => <option key={b.id} value={b.id}>{b.courses?.title} · {b.name}</option>)}
          </select>
        </label>
      </div>
      <div className="tabs">
        <button className={`tab ${tab === 'attendance' ? 'active' : ''}`} onClick={() => setTab('attendance')}>Attendance</button>
        <button className={`tab ${tab === 'progress' ? 'active' : ''}`} onClick={() => setTab('progress')}>Student progress</button>
      </div>
      {batch && tab === 'attendance' && <AttendanceTab batch={batch} setNotice={setNotice} />}
      {batch && tab === 'progress' && <ProgressTab batch={batch} setNotice={setNotice} />}
      {notice && <p className="notice">{notice}</p>}
    </section>
  );
}

function AttendanceTab({ batch, setNotice }) {
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [classId, setClassId] = useState('');
  const [present, setPresent] = useState(new Set());

  async function load() {
    const [c, s] = await Promise.all([
      supabase.from('classes').select('id, title, starts_at').eq('batch_id', batch.id).order('starts_at', { ascending: false }).limit(100),
      supabase.from('batch_enrollments').select('student_id, profiles(full_name)').eq('batch_id', batch.id),
    ]);
    if (c.error || s.error) return setNotice((c.error || s.error).message);
    setClasses(c.data ?? []);
    setStudents(s.data ?? []);
    setClassId((cur) => cur || c.data?.[0]?.id || '');
  }

  useEffect(() => { load(); }, [batch.id]);

  useEffect(() => {
    if (!classId) return setPresent(new Set());
    supabase.from('class_attendance').select('student_id').eq('class_id', classId).then(({ data, error }) => {
      if (error) return setNotice(error.message);
      setPresent(new Set((data ?? []).map((r) => r.student_id)));
    });
  }, [classId]);

  function toggle(id) {
    setPresent((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function save() {
    const ids = students.map((s) => s.student_id);
    const yes = ids.filter((id) => present.has(id)).map((student_id) => ({ class_id: classId, student_id, joined_at: new Date().toISOString() }));
    const no = ids.filter((id) => !present.has(id));
    const { error: e1 } = await supabase.from('class_attendance').upsert(yes, { onConflict: 'class_id,student_id' });
    if (e1) return setNotice(e1.message);
    if (no.length) {
      const { error: e2 } = await supabase.from('class_attendance').delete().eq('class_id', classId).in('student_id', no);
      if (e2) return setNotice(e2.message);
    }
    setNotice('Attendance saved.');
  }

  return (
    <div className="card2 form">
      <label>Class
        <select value={classId} onChange={(e) => setClassId(e.target.value)}>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.title} · {new Date(c.starts_at).toLocaleString()}</option>)}
        </select>
      </label>
      {!classes.length && <p className="muted">No classes for this batch yet. Schedule one in My classes.</p>}
      <ul className="list">
        {students.map((s) => (
          <li key={s.student_id} className="batch-row">
            <span>{s.profiles?.full_name || 'Student'}</span>
            <label className="row-actions"><input type="checkbox" checked={present.has(s.student_id)} onChange={() => toggle(s.student_id)} /> Present</label>
          </li>
        ))}
        {!students.length && <li className="muted">No students in this batch yet.</li>}
      </ul>
      {classId && students.length > 0 && <div className="form-actions"><button className="btn btn-primary" onClick={save}>Save attendance</button></div>}
    </div>
  );
}

function ProgressTab({ batch, setNotice }) {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    (async () => {
      const [students, classes, assignments, quizzes] = await Promise.all([
        supabase.from('batch_enrollments').select('student_id, profiles(full_name)').eq('batch_id', batch.id),
        supabase.from('classes').select('id').eq('batch_id', batch.id).lte('starts_at', new Date().toISOString()),
        supabase.from('assignments').select('id, max_marks').eq('batch_id', batch.id),
        supabase.from('quizzes').select('id').eq('course_id', batch.course_id),
      ]);
      const err = students.error || classes.error || assignments.error || quizzes.error;
      if (err) return setNotice(err.message);
      const ids = (students.data ?? []).map((s) => s.student_id);
      const classIds = (classes.data ?? []).map((c) => c.id);
      const asgIds = (assignments.data ?? []).map((a) => a.id);
      const quizIds = (quizzes.data ?? []).map((q) => q.id);
      const [att, subs, atts] = await Promise.all([
        classIds.length ? supabase.from('class_attendance').select('student_id, class_id').in('class_id', classIds) : { data: [] },
        asgIds.length ? supabase.from('submissions').select('student_id, assignment_id, marks').in('assignment_id', asgIds) : { data: [] },
        quizIds.length ? supabase.from('quiz_attempts').select('student_id, auto_score, manual_score, status').in('quiz_id', quizIds) : { data: [] },
      ]);
      const maxByAsg = Object.fromEntries((assignments.data ?? []).map((a) => [a.id, Number(a.max_marks) || 10]));
      const out = (students.data ?? []).map((s) => {
        const mine = ids.includes(s.student_id);
        const presentCount = (att.data ?? []).filter((a) => a.student_id === s.student_id).length;
        const graded = (subs.data ?? []).filter((x) => x.student_id === s.student_id && x.marks != null);
        const asgPct = graded.length
          ? Math.round(graded.reduce((t, x) => t + (Number(x.marks) / (maxByAsg[x.assignment_id] || 10)) * 100, 0) / graded.length)
          : null;
        const tests = (atts.data ?? []).filter((x) => x.student_id === s.student_id && x.status === 'graded');
        const testAvg = tests.length
          ? Math.round(tests.reduce((t, x) => t + (Number(x.auto_score) || 0) + (Number(x.manual_score) || 0), 0) / tests.length * 10) / 10
          : null;
        return {
          id: s.student_id,
          name: mine ? (s.profiles?.full_name || 'Student') : 'Student',
          attendance: classIds.length ? Math.round((presentCount / classIds.length) * 100) : null,
          assignments: asgPct,
          tests: testAvg,
        };
      });
      setRows(out);
    })();
  }, [batch.id]);

  if (!rows) return <p className="muted">Loading progress…</p>;
  const pct = (v) => (v == null ? '—' : `${v}%`);

  return (
    <div className="card2">
      <table className="table">
        <thead><tr><th>Student</th><th>Attendance</th><th>Assignments (avg)</th><th>Tests (avg score)</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.name}</td>
              <td>{pct(r.attendance)}</td>
              <td>{pct(r.assignments)}</td>
              <td>{r.tests ?? '—'}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={4} className="muted">No students in this batch yet.</td></tr>}
        </tbody>
      </table>
      <p className="muted small">Attendance counts classes that have already started. Assignment averages use graded work only.</p>
    </div>
  );
}
