import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { openFile } from '../../lib/storage.js';

// Grade quiz attempts (manual part) and assignment submissions for one course.
export default function Grading({ courseId }) {
  const [view, setView] = useState('quiz');
  const [quizzes, setQuizzes] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [rows, setRows] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [notice, setNotice] = useState('');

  useEffect(() => {
    Promise.all([
      supabase.from('quizzes').select('id, title, pass_marks').eq('course_id', courseId),
      supabase.from('assignments').select('id, title, max_marks').eq('course_id', courseId),
    ]).then(([q, a]) => {
      setQuizzes(q.data ?? []);
      setAssignments(a.data ?? []);
      setSelectedId('');
      setRows([]);
    });
  }, [courseId]);

  useEffect(() => {
    if (!selectedId) return setRows([]);
    if (view === 'quiz') {
      supabase.from('quiz_attempts')
        .select('id, auto_score, manual_score, status, submitted_at, profiles(full_name)')
        .eq('quiz_id', selectedId).order('submitted_at')
        .then(({ data, error }) => { if (error) setNotice(error.message); setRows(data ?? []); });
    } else {
      supabase.from('submissions')
        .select('id, text_answer, file_url, submitted_at, marks, feedback, profiles(full_name)')
        .eq('assignment_id', selectedId).order('submitted_at')
        .then(({ data, error }) => { if (error) setNotice(error.message); setRows(data ?? []); });
    }
  }, [selectedId, view]);

  async function saveQuizGrade(row) {
    const value = Number(drafts[row.id]);
    if (Number.isNaN(value) || value < 0) return setNotice('Enter a valid manual score.');
    const { error } = await supabase.from('quiz_attempts')
      .update({ manual_score: value, status: 'graded' }).eq('id', row.id);
    setNotice(error ? error.message : 'Grade saved.');
    setSelectedId((id) => id); // reload rows
    setRows((rs) => rs.map((r) => (r.id === row.id ? { ...r, manual_score: value, status: 'graded' } : r)));
  }

  async function saveAssignmentGrade(row) {
    const value = Number(drafts[row.id]);
    const max = assignments.find((a) => a.id === selectedId)?.max_marks ?? 100;
    if (Number.isNaN(value) || value < 0 || value > max) return setNotice(`Marks must be between 0 and ${max}.`);
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase.from('submissions').update({
      marks: value,
      feedback: drafts[`${row.id}_fb`] ?? row.feedback ?? '',
      graded_by: auth.user.id,
      graded_at: new Date().toISOString(),
    }).eq('id', row.id);
    setNotice(error ? error.message : 'Grade saved.');
    setRows((rs) => rs.map((r) => (r.id === row.id ? { ...r, marks: value } : r)));
  }

  const list = view === 'quiz' ? quizzes : assignments;

  return (
    <div className="section-stack">
      <div className="card form-card">
        <div className="tabs">
          <button className={`tab ${view === 'quiz' ? 'active' : ''}`} onClick={() => { setView('quiz'); setSelectedId(''); }}>Quiz attempts</button>
          <button className={`tab ${view === 'assignment' ? 'active' : ''}`} onClick={() => { setView('assignment'); setSelectedId(''); }}>Assignment submissions</button>
        </div>
        <div className="form">
          <label>{view === 'quiz' ? 'Quiz' : 'Assignment'}
            <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
              <option value="">Select</option>
              {list.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
            </select>
          </label>
        </div>
      </div>

      {selectedId && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              {view === 'quiz'
                ? <tr><th>Student</th><th>Auto score</th><th>Manual score</th><th>Status</th><th></th></tr>
                : <tr><th>Student</th><th>Answer</th><th>Marks</th><th>Feedback</th><th></th></tr>}
            </thead>
            <tbody>
              {rows.map((r) => view === 'quiz' ? (
                <tr key={r.id}>
                  <td>{r.profiles?.full_name || 'Student'}</td>
                  <td>{r.auto_score}</td>
                  <td>
                    <input type="number" min="0" style={{ width: 90 }} defaultValue={r.manual_score ?? ''}
                      onChange={(e) => setDrafts({ ...drafts, [r.id]: e.target.value })} />
                  </td>
                  <td><span className={`pill ${r.status === 'graded' ? 'ok' : 'warn'}`}>{r.status}</span></td>
                  <td><button className="btn btn-ghost btn-sm" onClick={() => saveQuizGrade(r)}>Save</button></td>
                </tr>
              ) : (
                <tr key={r.id}>
                  <td>{r.profiles?.full_name || 'Student'}</td>
                  <td style={{ maxWidth: 320 }}>
                    {r.text_answer || (r.file_url ? 'File submitted' : '—')}
                    {r.file_url && (
                      <button className="btn btn-ghost btn-sm" style={{ marginLeft: 6 }}
                        onClick={() => openFile('submissions', r.file_url).catch((err) => setNotice(err.message))}>Open file</button>
                    )}
                  </td>
                  <td>
                    <input type="number" min="0" style={{ width: 90 }} defaultValue={r.marks ?? ''}
                      onChange={(e) => setDrafts({ ...drafts, [r.id]: e.target.value })} />
                  </td>
                  <td>
                    <input placeholder="Feedback" defaultValue={r.feedback ?? ''}
                      onChange={(e) => setDrafts({ ...drafts, [`${r.id}_fb`]: e.target.value })} />
                  </td>
                  <td><button className="btn btn-ghost btn-sm" onClick={() => saveAssignmentGrade(r)}>Save</button></td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={5}>No submissions yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}
