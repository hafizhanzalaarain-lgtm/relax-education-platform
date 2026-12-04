import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import UsersSection from './admin/UsersSection.jsx';
import CoursesSection from './admin/CoursesSection.jsx';
import AssessmentManager from '../components/assessments/AssessmentManager.jsx';
import MaterialsEditor from '../components/MaterialsEditor.jsx';
import AdmissionsSection from './admin/AdmissionsSection.jsx';
import SettingsSection from './admin/SettingsSection.jsx';
import PlannedSection from './admin/PlannedSection.jsx';

// Each control lives in its own section. superOnly sections are hidden from Admins.
const SECTIONS = [
  { id: 'users', label: 'Users & Roles', icon: '👥', superOnly: false, render: (p) => <UsersSection isSuper={p.isSuper} /> },
  { id: 'courses', label: 'Courses', icon: '📚', superOnly: false, render: () => <CoursesSection /> },
  {
    id: 'classes', label: 'Live Classes', icon: '🎥', superOnly: false,
    render: () => <PlannedSection title="Live class scheduling" phase="Phase 2a"
      description="Schedule classes, join with one click, attendance, and host controls."
      needs={['Realtime signaling setup', 'Classroom UI (camera, mic, chat, whiteboard)', 'Attendance records']} />,
  },
  {
    id: 'assessments', label: 'Assessments', icon: '📝', superOnly: false,
    render: () => <AssessmentManager />,
  },
  {
    id: 'admissions', label: 'Admissions', icon: '🎓', superOnly: false,
    render: ({ isSuper }) => <AdmissionsSection isSuper={isSuper} />,
  },
  {
    id: 'materials', label: 'Materials', icon: '📁', superOnly: false,
    render: () => <MaterialsEditor />,
  },
  {
    id: 'certificates', label: 'Certificates', icon: '🏅', superOnly: false,
    render: () => <PlannedSection title="Certificates" phase="Phase 2a"
      description="Templates, automatic issuing after completion, and public verification by serial number."
      needs={['Template designer', 'PDF generation (Edge Function)', 'Public verification page']} />,
  },
  {
    id: 'cms', label: 'Website CMS', icon: '🧩', superOnly: false,
    render: () => <PlannedSection title="Block-based CMS" phase="Phase 2a"
      description="Edit the homepage, banners, FAQ, footer and custom pages without code."
      needs={['Block editor with drag and drop', 'Draft and publish, preview', 'Media library in Storage']} />,
  },
  {
    id: 'meetings', label: 'Meeting Servers', icon: '🛰️', superOnly: true,
    render: () => <PlannedSection title="Meeting servers" phase="Phase 2b"
      description="Monitor active meetings, participants, bandwidth, and set meeting limits."
      needs={['mediasoup media server on a VPS', 'coturn TURN server', 'Monitoring endpoint']} />,
  },
  {
    id: 'payments', label: 'Payments', icon: '💳', superOnly: true,
    render: () => <PlannedSection title="Payments and subscriptions" phase="Phase 3"
      description="Paid courses, subscriptions, coupons, invoices, and refunds."
      needs={['Payment gateway merchant accounts (JazzCash, Easypaisa, or bank)', 'Payment webhook (Edge Function)']} />,
  },
  {
    id: 'notifications', label: 'Notifications', icon: '🔔', superOnly: false,
    render: () => <PlannedSection title="Notifications and templates" phase="Phase 3"
      description="Email and in-app alerts with editable templates."
      needs={['Email provider account', 'Notification templates UI']} />,
  },
  {
    id: 'analytics', label: 'Analytics & Reports', icon: '📊', superOnly: false,
    render: () => <PlannedSection title="Analytics and exports" phase="Phase 3"
      description="Live charts for users, enrollments, attendance, and results. Export as PDF, Excel or CSV."
      needs={['Date filters', 'Export Edge Function']} />,
  },
  {
    id: 'security', label: 'Security & Audit', icon: '🔐', superOnly: true,
    render: () => <PlannedSection title="Security and audit log" phase="Phase 3"
      description="Who changed what, when. Session list and account lockouts."
      needs={['Audit log table and triggers', 'Session management']} />,
  },
  { id: 'settings', label: 'Teacher Panel, Modules & Branding', icon: '⚙️', superOnly: true, render: () => <SettingsSection /> },
];

export default function AdminConsole() {
  const { role } = useAuth();
  const isSuper = role === 'super_admin';
  const visible = SECTIONS.filter((s) => !s.superOnly || isSuper);
  const [activeId, setActiveId] = useState('users');
  const active = visible.find((s) => s.id === activeId) ?? visible[0];

  return (
    <section className="container section">
      <div className="section-head">
        <span className="pill">{isSuper ? 'Super Admin' : 'Admin'} console</span>
        <h2>Control center</h2>
        <p>Each area below is controlled separately. Items marked "Coming" are not built yet.</p>
      </div>

      <div className="admin-shell">
        <nav className="admin-nav" aria-label="Admin sections">
          {visible.map((s) => (
            <button
              key={s.id}
              className={`admin-nav-item ${active.id === s.id ? 'active' : ''}`}
              onClick={() => setActiveId(s.id)}
            >
              <span aria-hidden="true">{s.icon}</span> {s.label}
            </button>
          ))}
        </nav>

        <div className="admin-body">
          <h3 className="section-title">{active.icon} {active.label}</h3>
          {active.render({ isSuper })}
        </div>
      </div>
    </section>
  );
}
