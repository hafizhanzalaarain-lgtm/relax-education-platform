import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Classroom } from '../lib/classroom.js';

// Video tile: attaches a MediaStream to a <video> element.
function Tile({ stream, label, muted = false }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && stream) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <div style={tile}>
      <video ref={ref} autoPlay playsInline muted={muted} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      <span style={tileLabel}>{label}</span>
    </div>
  );
}

export default function LiveClass() {
  const { classId } = useParams();
  const { profile } = useAuth();
  const [liveClass, setLiveClass] = useState(null);
  const [denied, setDenied] = useState(false);
  const [joined, setJoined] = useState(false);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState({ local: null, remote: [] });
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [notice, setNotice] = useState('');
  const roomRef = useRef(null);

  useEffect(() => {
    supabase.from('classes').select('id, title, room_id, starts_at, duration_minutes').eq('id', classId).maybeSingle()
      .then(({ data }) => {
        if (!data) setDenied(true);
        setLiveClass(data ?? null);
      });
    return () => roomRef.current?.leave();
  }, [classId]);

  async function join() {
    if (!liveClass?.room_id) return;
    setBusy(true);
    setNotice('');
    try {
      const room = new Classroom({
        roomId: liveClass.room_id,
        name: profile?.full_name || 'Student',
        onUpdate: setState,
        onChat: setMessages,
      });
      roomRef.current = room;
      await room.start();
      setJoined(true);
      // Attendance: record the join. Ignored if the policy does not allow it yet.
      const { data: auth } = await supabase.auth.getUser();
      supabase.from('class_attendance')
        .upsert({ class_id: liveClass.id, student_id: auth.user.id, joined_at: new Date().toISOString(), left_at: null },
          { onConflict: 'class_id,student_id' })
        .then(() => {});
    } catch (err) {
      setNotice(err.message || 'Could not start camera or microphone. Check browser permissions.');
      roomRef.current?.leave();
    } finally {
      setBusy(false);
    }
  }

  function leave() {
    roomRef.current?.leave();
    roomRef.current = null;
    setJoined(false);
    setState({ local: null, remote: [] });
  }

  function toggleMic() {
    setMicOn(roomRef.current?.toggleMic() ?? micOn);
  }

  function toggleCam() {
    setCamOn(roomRef.current?.toggleCamera() ?? camOn);
  }

  function send(e) {
    e.preventDefault();
    const t = text.trim();
    if (!t || !roomRef.current) return;
    roomRef.current.sendChat(t);
    setText('');
  }

  if (denied) return <section className="container section"><p>You do not have access to this class, or it does not exist.</p></section>;
  if (!liveClass) return <p className="container section">Loading...</p>;

  return (
    <section className="container section">
      <div className="section-head">
        <span className="pill">{joined ? 'Live' : 'Not joined'}</span>
        <h2>{liveClass.title}</h2>
        <p className="muted small">{new Date(liveClass.starts_at).toLocaleString()} · {liveClass.duration_minutes} min</p>
      </div>

      {!joined && (
        <div className="card form-card">
          <p className="muted">Your camera and microphone are used only inside this classroom. Nothing is recorded.</p>
          <div className="form-actions">
            <button className="btn btn-primary" onClick={join} disabled={busy}>{busy ? 'Connecting...' : 'Join class'}</button>
          </div>
        </div>
      )}

      {joined && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 300px', gap: 16 }}>
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
              <Tile stream={state.local} label="You" muted />
              {state.remote.map((p) => <Tile key={p.id} stream={p.stream} label={p.name} />)}
            </div>
            <div className="form-actions" style={{ marginTop: 12 }}>
              <button className="btn btn-ghost" onClick={toggleMic}>{micOn ? 'Mute mic' : 'Unmute mic'}</button>
              <button className="btn btn-ghost" onClick={toggleCam}>{camOn ? 'Turn camera off' : 'Turn camera on'}</button>
              <button className="btn btn-primary" onClick={leave}>Leave class</button>
            </div>
            <p className="muted small">{state.remote.length + 1} in the room</p>
          </div>

          <aside className="card form-card" style={{ display: 'flex', flexDirection: 'column', minHeight: 360 }}>
            <h3>Chat</h3>
            <div style={{ flex: 1, overflowY: 'auto', maxHeight: 420 }}>
              {messages.map((m, i) => (
                <p key={i} className="small"><strong>{m.name}:</strong> {m.text}</p>
              ))}
              {!messages.length && <p className="muted small">No messages yet.</p>}
            </div>
            <form onSubmit={send} style={{ display: 'flex', gap: 6, marginTop: 8 }}>
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message" style={{ flex: 1 }} />
              <button className="btn btn-primary btn-sm">Send</button>
            </form>
          </aside>
        </div>
      )}

      {!joined && <p className="small"><Link to="/dashboard">Back to dashboard</Link></p>}
      {notice && <p className="notice">{notice}</p>}
    </section>
  );
}

const tile = {
  position: 'relative',
  aspectRatio: '16 / 9',
  background: '#0f0b2e',
  borderRadius: 12,
  overflow: 'hidden',
};

const tileLabel = {
  position: 'absolute',
  left: 8,
  bottom: 8,
  background: 'rgba(0,0,0,0.55)',
  color: '#fff',
  padding: '2px 8px',
  borderRadius: 6,
  fontSize: 12,
};
