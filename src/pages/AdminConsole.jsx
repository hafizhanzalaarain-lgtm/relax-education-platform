import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import UsersSection from './admin/UsersSection.jsx';
import TeachersSection from './admin/TeachersSection.jsx';
import StudentsSection from './admin/StudentsSection.jsx';
import AdminHome from './admin/AdminHome.jsx';
import AdminTopbar from '../components/AdminTopbar.jsx';
import Logo from '../components/Logo.jsx';
import { LayoutDashboard, Users, BookOpen, Video, ClipboardList, Award, FileText, Bell, BarChart3, Settings, CreditCard, Shield, Newspaper, Folder, Radio, GraduationCap, ChevronDown, Mail, Inbox, Medal, ImageIcon } from '../components/icons.js';

const ICONS = {
  dashboard: LayoutDashboard, users: Users, courses: BookOpen, classes: Video, assessments: ClipboardList,
  certificates: Award, cms: FileText, notifications: Bell, analytics: BarChart3, settings: Settings,
  admissions: GraduationCap, materials: Folder, meetings: Radio, payments: CreditCard, security: Shield,
  messages: Mail, pages: FileText, gallery: ImageIcon, enquiries: Inbox, badges: Medal,
};
import CoursesSection from './admin/CoursesSection.jsx';
import AssessmentManager from '../components/assessments/AssessmentManager.jsx';
import MaterialsEditor from '../components/MaterialsEditor.jsx';
import AdmissionsSection from './admin/AdmissionsSection.jsx';
import CertificatesSection from './admin/CertificatesSection.jsx';
import AnalyticsSection from './admin/AnalyticsSection.jsx';
import CmsSection from './admin/CmsSection.jsx';
import ClassesSection from './admin/ClassesSection.jsx';
import PageBlocksSection from './admin/PageBlocksSection.jsx';
import GallerySection from './admin/GallerySection.jsx';
import BadgesSection from './admin/BadgesSection.jsx';
import EnquiriesSection from './admin/EnquiriesSection.jsx';
import AuditSection from './admin/AuditSection.jsx';
import SettingsSection from './admin/SettingsSection.jsx';
import MeetingServersSection from './admin/MeetingServersSection.jsx';
import PaymentsSection from './admin/PaymentsSection.jsx';
import NotificationsSection from './admin/NotificationsSection.jsx';
import Messages from './Messages.jsx';

// Each control lives in its own section. superOnly sections are hidden from Admins.
const SECTIONS = [
  { id: 'dashboard', label: 'Dashboard', icon: '🏠', superOnly: false, render: ({ go }) => <AdminHome onNavigate={go} /> },
  { id: 'users', label: 'Users', icon: '👥', superOnly: false, render: (p) => (p.usersRole === 'teacher' ? <TeachersSection /> : p.usersRole === 'student' ? <StudentsSection /> : <UsersSection isSuper={p.isSuper} roleFilter={p.usersRole} />) },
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
  { id: 'messages', label: 'Messages', icon: '💬', superOnly: false, render: () => <Messages /> },
  { id: 'pages', label: 'Website Pages', icon: '🧩', superOnly: false, render: () => <PageBlocksSection /> },
  { id: 'gallery', label: 'Gallery', icon: '🖼️', superOnly: false, render: () => <GallerySection /> },
  { id: 'enquiries', label: 'Enquiries', icon: '✉️', superOnly: false, render: () => <EnquiriesSection /> },
  { id: 'badges', label: 'Badges', icon: '🏅', superOnly: false, render: () => <BadgesSection /> },
  { id: 'settings', label: 'Teacher Panel, Modules & Branding', icon: '⚙️', superOnly: true, render: () => <SettingsSection /> },
];

export default function AdminConsole() {
  const { role } = useAuth();
  const isSuper = role === 'super_admin';
  // Order matches the approved design; extra modules follow under "More".
  const ORDER = ['dashboard', 'users', 'courses', 'classes', 'assessments', 'certificates', 'cms', 'notifications', 'messages', 'pages', 'gallery', 'enquiries', 'badges', 'analytics', 'settings', 'admissions', 'materials', 'meetings', 'payments', 'security'];
  const visible = SECTIONS
    .filter((s) => !s.superOnly || isSuper)
    .sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  const MORE_FROM = visible.findIndex((s) => s.id === 'admissions');
  const [activeId, setActiveId] = useState('dashboard');
  const [navOpen, setNavOpen] = useState(false);
  const [usersRole, setUsersRole] = useState(null);
  const active = visible.find((s) => s.id === activeId) ?? visible[0];

  return (
    <section className="admin-page">
      <div className="admin-shell">
        <aside className={`admin-nav ${navOpen ? 'open' : ''}`} aria-label="Admin sections">
          <div className="admin-brand">
            <Logo size={40} />
            <div>
              <div className="admin-brand-name">Let's English</div>
              <div className="admin-brand-sub">{isSuper ? 'Super Admin panel' : 'Admin panel'}</div>
            </div>
          </div>
          {visible.map((s, i) => (
            <div key={s.id}>
              {i === MORE_FROM && <div className="admin-nav-group">More</div>}
              <button
                className={`admin-nav-item ${active.id === s.id ? 'active' : ''}`}
                onClick={() => { if (s.id === 'users') setUsersRole(null); setActiveId(s.id); setNavOpen(false); }}
              >
                {(() => { const I = ICONS[s.id]; return I ? <I size={18} aria-hidden="true" /> : null; })()} <span>{s.label}</span>
                {s.id === 'users' && <ChevronDown size={16} className="admin-chev" aria-hidden="true" />}
              </button>
              {s.id === 'users' && active.id === 'users' && (
                <div className="admin-sub">
                  {[['Teachers', 'teacher'], ['Students', 'student'], ['Admin Staff', 'staff']].map(([t, key]) => (
                    <button key={t} className={`admin-sub-item ${usersRole === key ? 'on' : ''}`}
                      onClick={() => { setUsersRole(key); setActiveId('users'); setNavOpen(false); }}>{t}</button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </aside>

        <div className="admin-main">
          <AdminTopbar onOpenSection={setActiveId} onToggleNav={() => setNavOpen((v) => !v)} />
          <div className="admin-body">
            <h3 className="section-title">{active.label}</h3>
            {active.render({ isSuper, go: setActiveId, usersRole })}
          </div>
        </div>
      </div>
    </section>
  );
}
