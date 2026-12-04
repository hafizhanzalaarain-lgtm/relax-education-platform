import PanelShell from '../../components/PanelShell.jsx';

// Student panel menu. Each item is a nested route under /student.
export const STUDENT_MENU = [
  { to: '', label: 'Dashboard', icon: '🏠', end: true },
  { to: 'courses', label: 'My courses', icon: '📚' },
  { to: 'classes', label: 'Live classes', icon: '🎥' },
  { to: 'tests', label: 'Tests and results', icon: '📝' },
  { to: 'certificates', label: 'Certificates', icon: '🏅' },
  { to: 'vocabulary', label: 'Vocabulary', icon: '🔤' },
  { to: 'speaking', label: 'Speaking practice', icon: '🎤' },
];

export default function StudentPanel() {
  return <PanelShell title="Student panel" items={STUDENT_MENU} />;
}
