import PanelShell from '../../components/PanelShell.jsx';

// Teacher panel menu. Each item is a nested route under /teacher.
export const TEACHER_MENU = [
  { to: '', label: 'Dashboard', icon: '🏠', end: true },
  { to: 'classes', label: 'My classes', icon: '🗓️' },
  { to: 'materials', label: 'Materials', icon: '📁' },
  { to: 'assignments', label: 'Assignments', icon: '📋' },
  { to: 'tests', label: 'Tests and grading', icon: '📝' },
  { to: 'progress', label: 'Attendance and progress', icon: '📈' },
  { to: 'lessons', label: 'Lessons', icon: '📖' },
  { to: 'classroom', label: 'Teaching tools', icon: '🎥' },
];

export default function TeacherPanel() {
  return <PanelShell title="Teacher panel" items={TEACHER_MENU} />;
}
