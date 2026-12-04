import { Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import Protected from './components/Protected.jsx';
import Home from './pages/Home.jsx';
import About from './pages/About.jsx';
import Contact from './pages/Contact.jsx';
import Gallery from './pages/Gallery.jsx';
import Auth from './pages/Auth.jsx';
import TeacherLogin from './pages/TeacherLogin.jsx';
import Setup from './pages/Setup.jsx';
import AdminConsole from './pages/AdminConsole.jsx';
import Courses from './pages/Courses.jsx';
import CourseDetail from './pages/CourseDetail.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Admission from './pages/Admission.jsx';
import TestTake from './pages/TestTake.jsx';
import LiveClass from './pages/LiveClass.jsx';
import Verify from './pages/Verify.jsx';
import Certificate from './pages/Certificate.jsx';
import Messages, { MessagesRedirect } from './pages/Messages.jsx';
import Teacher from './pages/Teacher.jsx';
import TeacherPanel from './pages/teacher/TeacherPanel.jsx';
import TeacherHome from './pages/teacher/TeacherHome.jsx';
import StudentPanel from './pages/student/StudentPanel.jsx';
import StudentHome from './pages/student/StudentHome.jsx';
import StudentCertificates from './pages/student/StudentCertificates.jsx';
import StudentClasses from './pages/student/StudentClasses.jsx';
import TeacherClasses from './pages/teacher/TeacherClasses.jsx';
import StudentTests from './pages/student/StudentTests.jsx';
import StudentMaterials from './pages/student/StudentMaterials.jsx';
import StudentAssignments from './pages/student/StudentAssignments.jsx';
import StudentProfile from './pages/student/StudentProfile.jsx';
import TeacherAssignments from './pages/teacher/TeacherAssignments.jsx';
import AssessmentManager from './components/assessments/AssessmentManager.jsx';
import TeacherProgress from './pages/teacher/TeacherProgress.jsx';
import LessonsEditor from './components/LessonsEditor.jsx';
import MaterialsEditor from './components/MaterialsEditor.jsx';
import NotificationsPage from './pages/NotificationsPage.jsx';

// Admin, Teacher and Student panels have their own sidebar, so the public site navbar and footer are hidden there.
const PANEL_PATH = /^\/(admin|teacher|student)(\/|$)/;

export default function App() {
  const { pathname } = useLocation();
  const inPanel = PANEL_PATH.test(pathname);

  return (
    <>
      {!inPanel && <Navbar />}
      <main className={inPanel ? 'panel-main' : undefined}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Auth />} />
          <Route path="/teacher-login" element={<TeacherLogin />} />
          <Route path="/setup" element={<Setup />} />
          <Route path="/admin" element={<Protected roles={['super_admin', 'admin']}><AdminConsole /></Protected>} />
          <Route path="/courses/:courseId" element={<Protected><CourseDetail /></Protected>} />
          <Route path="/admission" element={<Admission />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/gallery" element={<Gallery />} />
          <Route path="/dashboard" element={<Protected><Dashboard /></Protected>} />
          <Route path="/tests/:testId" element={<Protected><TestTake /></Protected>} />
          <Route path="/live/:classId" element={<Protected><LiveClass /></Protected>} />
          <Route path="/verify/:serial" element={<Verify />} />
          <Route path="/certificate/:serial" element={<Certificate />} />
          <Route path="/messages" element={<Protected><MessagesRedirect /></Protected>} />
          <Route path="/teacher" element={<Protected roles={['teacher', 'admin', 'super_admin']}><TeacherPanel /></Protected>}>
            <Route index element={<TeacherHome />} />
            <Route path="classroom" element={<Teacher />} />
            <Route path="classes" element={<TeacherClasses />} />
            <Route path="materials" element={<MaterialsEditor mode="teacher" />} />
            <Route path="assignments" element={<TeacherAssignments />} />
            <Route path="tests" element={<AssessmentManager />} />
            <Route path="progress" element={<TeacherProgress />} />
            <Route path="lessons" element={<LessonsEditor />} />
            <Route path="messages" element={<Messages />} />
            <Route path="notifications" element={<NotificationsPage />} />
          </Route>
          <Route path="/student" element={<Protected><StudentPanel /></Protected>}>
            <Route index element={<StudentHome />} />
            <Route path="courses" element={<Courses />} />
            <Route path="certificates" element={<StudentCertificates />} />
            <Route path="classes" element={<StudentClasses />} />
            <Route path="tests" element={<StudentTests />} />
            <Route path="materials" element={<StudentMaterials />} />
            <Route path="assignments" element={<StudentAssignments />} />
            <Route path="profile" element={<StudentProfile />} />
            <Route path="messages" element={<Messages />} />
            <Route path="notifications" element={<NotificationsPage />} />
          </Route>
        </Routes>
      </main>
      {!inPanel && (
        <footer className="footer">
          <div>© 2026 Relax International Online Academy</div>
          <span className="credit">
            <span className="spark">✦</span> Built with Claude Haiku 5.5 by Anthropic
          </span>
        </footer>
      )}
    </>
  );
}
