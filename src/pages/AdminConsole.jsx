import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import UsersSection from './admin/UsersSection.jsx';
import AdminHome from './admin/AdminHome.jsx';
import AdminTopbar from '../components/AdminTopbar.jsx';
import Logo from '../components/Logo.jsx';
import CoursesSection from './admin/CoursesSection.jsx';
import AssessmentManager from '../components/assessments/AssessmentManager.jsx';
import MaterialsEditor from '../components/MaterialsEditor.jsx';
import AdmissionsSection from './admin/AdmissionsSection.jsx';
import CertificatesSection from './admin/CertificatesSection.jsx';
import AnalyticsSection from './admin/AnalyticsSection.jsx';
import CmsSection from './admin/CmsSection.jsx';
import ClassesSection from './admin/ClassesSection.jsx';
import BlogSection from './admin/BlogSection.jsx';
import AuditSection from './admin/AuditSection.jsx';
import SettingsSection from './admin/SettingsSection.jsx';
import MeetingServersSection from './admin/MeetingServersSection.jsx';
import PaymentsSection from './admin/PaymentsSection.jsx';
import NotificationsSection from './admin/NotificationsSection.jsx';

// Each control lives in its own section. superOnly sections are hidden from Admins.
const SECTIONS = [
  { id: 'dashboard', label: 'Dashboard', icon: '🏠', superOnly: false, render: ({ go }) => <AdminHome onNavigate={go} /> },
  { id: 'users', label: 'Users', icon: '👥', superOnly: false, render: (p) => <UsersSection isSuper={p.isSuper} /> },
  { id: 'courses', label: 'Courses', icon: '📚', superOnly: false, render: () => <CoursesSection /> },
  {
    id: 'classes', label: 'Classes', icon: '🎥', superOnly: false,
    render: () => <ClassesSection />,
  },
  {
    id: 'assessments', label: 'Quizzes & Tests', icon: '📝', superOnly: false,
    render: () => <AssessmentManager />,
  },
  {
    id: 'admissions', label: 'Admissions', icon: '🎓', superOnly: false,
    render: ({ isSuper }) => <AdmissionsSection isSuper={isSuper} />,
  },
  {
    id: 'blog', label: 'Blog', icon: '📰', superOnly: false,
    render: () => <BlogSection />,
  },
  {
    id: 'materials', label: 'Materials', icon: '📁', superOnly: false,
    render: () => <MaterialsEditor />,
  },
  {
    id: 'certificates', label: 'Certificates', icon: '🏅', superOnly: false,
    render: () => <CertificatesSection />,
  },
  {
    id: 'cms', label: 'Content Pages', icon: '🧩', superOnly: true,
    render: () => <CmsSection />,
  },
  {
    id: 'meetings', label: 'Meeting Servers', icon: '🛰️', superOnly: false,
    render: () => <MeetingServersSection />,
  },
  {
    id: 'payments', label: 'Fees & Payments', icon: '💳', superOnly: false,
    render: () => <PaymentsSection />,
  },
  {
    id: 'notifications', label: 'Notifications', icon: '🔔', superOnly: false,
    render: () => <NotificationsSection />,
  },
  {
    id: 'analytics', label: 'Reports & Analytics', icon: '📊', superOnly: false,
    render: () => <AnalyticsSection />,
  },
  {
    id: 'security', label: 'Security & Audit', icon: '🔐', superOnly: true,
    render: () => <AuditSection />,
  },
  { id: 'settings', label: 'Teacher Panel, Modules & Branding', icon: '⚙️', superOnly: true, render: () => <SettingsSection /> },
];

export default function AdminConsole() {
  const { role } = useAuth();
  const isSuper = role === 'super_admin';
  const visible = SECTIONS.filter((s) => !s.superOnly || isSuper);
  const [activeId, setActiveId] = useState('dashboard');
  const active = visible.find((s) => s.id === activeId) ?? visible[0];

  return (
    <section className="admin-page">
      <div className="admin-shell">
        <aside className="admin-nav" aria-label="Admin sections">
          <div className="admin-brand">
            <Logo size={40} />
            <div>
              <div className="admin-brand-name">Let's English</div>
              <div className="admin-brand-sub">{isSuper ? 'Super Admin panel' : 'Admin panel'}</div>
            </div>
          </div>
          {visible.map((s) => (
            <button
              key={s.id}
              className={`admin-nav-item ${active.id === s.id ? 'active' : ''}`}
              onClick={() => setActiveId(s.id)}
            >
              <span aria-hidden="true">{s.icon}</span> {s.label}
            </button>
          ))}
        </aside>

        <div className="admin-main">
          <AdminTopbar onOpenSection={setActiveId} />
          <div className="admin-body">
            <h3 className="section-title">{active.label}</h3>
            {active.render({ isSuper, go: setActiveId })}
          </div>
        </div>
      </div>
    </section>
  );
}
