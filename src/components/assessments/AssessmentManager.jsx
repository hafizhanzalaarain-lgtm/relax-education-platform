import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import QuizEditor from './QuizEditor.jsx';
import AssignmentEditor from './AssignmentEditor.jsx';
import Grading from './Grading.jsx';

const TABS = [
  { id: 'quizzes', label: 'Quizzes' },
  { id: 'assignments', label: 'Assignments' },
  { id: 'grading', label: 'Grading' },
];

// Shared by Admin console and Teacher panel. Row Level Security limits which courses each user sees.
export default function AssessmentManager() {
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState('');
  const [tab, setTab] = useState('quizzes');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    supabase.from('courses').select('id, title').order('title').then(({ data }) => {
      setCourses(data ?? []);
      if (data?.length) setCourseId(data[0].id);
      setLoaded(true);
    });
  }, []);

  if (loaded && !courses.length) {
    return <div className="card form-card"><p>No courses yet. Create a course first, then add quizzes and assignments.</p></div>;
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
        <div className="tabs">
          {TABS.map((t) => (
            <button key={t.id} className={`tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </div>
      </div>

      {courseId && tab === 'quizzes' && <QuizEditor courseId={courseId} />}
      {courseId && tab === 'assignments' && <AssignmentEditor courseId={courseId} />}
      {courseId && tab === 'grading' && <Grading courseId={courseId} />}
    </div>
  );
}
