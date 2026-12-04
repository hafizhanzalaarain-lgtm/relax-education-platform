import PanelShell from '../../components/PanelShell.jsx';

// Teacher panel menu. Each item is a nested route under /teacher.
export const TEACHER_MENU = [
  { to: '', label: 'Teaching home', icon: '🏫', end: true },
  { to: 'vocabulary', label: 'Vocabulary', icon: '🔤' },
];

export default function TeacherPanel() {
  return <PanelShell title="Teacher panel" items={TEACHER_MENU} />;
}
