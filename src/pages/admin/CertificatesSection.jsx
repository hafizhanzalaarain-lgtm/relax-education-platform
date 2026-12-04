import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';

// Issue certificates to enrolled students and see what has been issued.
export default function CertificatesSection() {
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState('');
  const [students, setStudents] = useState([]);
  const [issued, setIssued] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [templateId, setTemplateId] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    supabase.from('courses').select('id, title').order('title').then(({ data }) => {
      setCourses(data ?? []);
      if (data?.length) setCourseId(data[0].id);
    });
    supabase.from('certificate_templates').select('id, name, design').order('name').then(({ data }) => {
      setTemplates(data ?? []);
      if (data?.length) setTemplateId(data[0].id);
    });
  }, []);

  async function load() {
    if (!courseId) return;
    const [enr, certs] = await Promise.all([
      supabase.from('course_enrollments').select('student_id, profiles(full_name)').eq('course_id', courseId),
      supabase.from('certificates').select('serial, issued_at, student_id, profiles(full_name)').eq('course_id', courseId).order('issued_at', { ascending: false }),
    ]);
    setStudents(enr.data ?? []);
    setIssued(certs.data ?? []);
  }

  useEffect(() => { load(); }, [courseId]);

  async function issue(studentId) {
    const { data, error } = await supabase.rpc('issue_certificate', { p_course_id: courseId, p_student_id: studentId, p_template_id: templateId || null });
    setNotice(error ? error.message : `Certificate issued. Serial: ${data}`);
    load();
  }

  const issuedFor = new Set(issued.map((c) => c.student_id));

  return (
    <div className="section-stack">
      <div className="card form-card" style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <label>Course
          <select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        <label>Certificate design
          <select value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
            {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
      </div>

      <div className="grid-2">
        <div className="card form-card">
          <h3>Enrolled students</h3>
          <ul className="list">
            {students.map((s) => (
              <li key={s.student_id} className="row-item">
                <span>{s.profiles?.full_name || 'Student'}</span>
                {issuedFor.has(s.student_id)
                  ? <span className="pill ok">Issued</span>
                  : <button className="btn btn-ghost btn-sm" onClick={() => issue(s.student_id)}>Issue certificate</button>}
              </li>
            ))}
            {!students.length && <li>No students enrolled yet.</li>}
          </ul>
        </div>

        <div className="card form-card">
          <h3>Issued ({issued.length})</h3>
          <ul className="list">
            {issued.map((c) => (
              <li key={c.serial}>
                {c.profiles?.full_name || 'Student'} · <code>{c.serial}</code>
                <div className="muted small">
                  Verify: <a href={`/verify/${c.serial}`} target="_blank" rel="noreferrer">/verify/{c.serial}</a>
                </div>
              </li>
            ))}
            {!issued.length && <li>No certificates issued yet.</li>}
          </ul>
        </div>
      </div>

      {notice && <p className="notice">{notice}</p>}
    </div>
  );
}
