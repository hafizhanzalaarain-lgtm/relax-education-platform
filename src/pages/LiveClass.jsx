import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';

// Temporary: embeds a Jitsi room. Planned upgrade: own meeting server (LiveKit) with whiteboard and presentation sharing.
export default function LiveClass() {
  const { classId } = useParams();
  const [liveClass, setLiveClass] = useState(null);

  useEffect(() => {
    supabase.from('live_classes').select('*').eq('id', classId).single().then(({ data }) => setLiveClass(data));
  }, [classId]);

  if (!liveClass) return <p className="container section">Loading...</p>;

  const room = liveClass.room_name || `relax-${classId}`;

  return (
    <section className="container section">
      <h2>{liveClass.title}</h2>
      <iframe
        title="Live class"
        src={`https://meet.jit.si/${encodeURIComponent(room)}`}
        allow="camera; microphone; display-capture; fullscreen"
        className="live-frame"
      />
    </section>
  );
}
