import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../context/AuthContext.jsx';

// Badges this student has earned. Admins award them from the Badges section.
export default function StudentBadges() {
  const { session } = useAuth();
  const [items, setItems] = useState(null);

  useEffect(() => {
    if (!session) return;
    supabase.from('student_badges').select('awarded_at, badges(name, icon, color, description)')
      .eq('student_id', session.user.id).order('awarded_at', { ascending: false })
      .then(({ data }) => setItems(data ?? []));
  }, [session]);

  if (!items) return null;

  return (
    <section className="card2">
      <div className="card2-head"><h3>My badges</h3></div>
      {items.length === 0 && <p className="muted small">No badges yet. Keep learning to earn them.</p>}
      <div className="badge-row">
        {items.map((it, i) => (
          <div key={i} className="badge-chip" style={{ borderColor: it.badges?.color }} title={it.badges?.description || ''}>
            <span className="badge-chip-icon" style={{ background: it.badges?.color }}>{it.badges?.icon}</span>
            <span>{it.badges?.name}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
