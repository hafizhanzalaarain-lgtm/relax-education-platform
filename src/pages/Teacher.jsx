import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import CoursesSection from './admin/CoursesSection.jsx';
import AssessmentManager from '../components/assessments/AssessmentManager.jsx';

// Teacher panel. Teachers see and manage only their own courses (enforced by Row Level Security).
export default function Teacher() {
  const { profile } = useAuth();
  const [tab, setTab] = useState('courses');

  return (
    <section className="container section">
      <div className="section-head">
        <span className="pill">Teacher panel</span>
        <h2>Welcome, {profile?.full_name || 'Teacher'}</h2>
        <p>Manage your courses, assignments, quizzes and grading.</p>
      </div>

      <div className="tabs">
        <button className={`tab ${tab === 'courses' ? 'active' : ''}`} onClick={() => setTab('courses')}>My courses</button>
        <button className={`tab ${tab === 'assessments' ? 'active' : ''}`} onClick={() => setTab('assessments')}>Assessments and grading</button>
      </div>

      {tab === 'courses' && <CoursesSection />}
      {tab === 'assessments' && <AssessmentManager />}
    </section>
  );
}
