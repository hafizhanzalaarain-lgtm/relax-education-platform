import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Classroom } from '../lib/classroom.js';
import Whiteboard from '../components/Whiteboard.jsx';

const STAFF = ['super_admin', 'admin', 'teacher'];
const COLORS = ['#0F4C5C', '#E8A33D', '#8B2C22', '#1C1B19'];
const EMOJI = ['👍', '👏', '❤️', '😂', '🎉', '🤔'];
const QUALITY = { good: ['Network good', '#2E7D5B'], fair: ['Network fair', '#E8A33D'], poor: ['Network poor', '#8B2C22'] };

// Video tile with name and status. Attaches a MediaStream to a <video>.
function Tile({ stream, name, mic = true, cam = true, hand = false, muted = false, screen = false, big = false }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && stream) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <div style={{ ...tile, minHeight: big ? 0 : 120 }}>
      {stream && (cam || screen)
        ? <video ref={ref} autoPlay playsInline muted={muted} style={{ width: '100%', height: '100%', objectFit: screen ? 'contain' : 'cover', background: '#000' }} />
        : <div style={avatar}>{(name || '?').slice(0, 1).toUpperCase()}</div>}
      <div style={tileFoot}>
        <span>{name}{screen ? ' · sharing screen' : ''}</span>
        <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {hand && <span style={badge('#E8A33D', '#1C1B19')}>Hand raised</span>}
          {!mic && <span style={badge('#2B2A27')}>Muted</span>}
          {!cam && !screen && <span style={badge('#2B2A27')}>Cam off</span>}
        </span>
      </div>
    </div>
  );
}

export default function LiveClass() {
  const { classId } = useParams();
  const { profile } = useAuth();
  const isStaff = STAFF.includes(profile?.role);
  const stageRef = useRef(null);

  const [liveClass, setLiveClass] = useState(null);
  const [denied, setDenied] = useState(false);
  const [joined, setJoined] = useState(false);
  const [busy, setBusy] = useState(false);
  const [room, setRoom] = useState({ local: null, remote: [], count: 0, quality: 'good', waiting: [], room: { locked: false, waiting: false }, polls: [] });
  const [messages, setMessages] = useState([]);
  const [strokes, setStrokes] = useState([]);
  const [share, setShare] = useState(null);
  const [shareUrl, setShareUrl] = useState('');
  const [stage, setStage] = useState('video');      // video | board | doc
  const [focus, setFocus] = useState(false);        // speaker (focus) view instead of gallery
  const [panel, setPanel] = useState('chat');       // chat | people | polls | notes
  const [text, setText] = useState('');
  const [to, setTo] = useState('');                 // '' = everyone, or a participant id
  const [notes, setNotes] = useState('');
  const [pdfs, setPdfs] = useState([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [color, setColor] = useState(COLORS[0]);
  const [notice, setNotice] = useState('');
  const [reactions, setReactions] = useState([]);
  const [pollQ, setPollQ] = useState('');
  const [pollOpts, setPollOpts] = useState('');
  const [ui, setUi] = useState({ mic: true, cam: true, hand: false, screen: false });
  const roomRef = useRef(null);
  const attendanceRef = useRef(null);

  useEffect(() => {
    supabase.from('classes').select('id, title, room_id, starts_at, duration_minutes, course_id')
      .eq('id', classId).maybeSingle()
      .then(({ data }) => {
        if (!data) setDenied(true);
        setLiveClass(data ?? null);
      });
    return () => roomRef.current?.leave();
  }, [classId]);

  // Show a shared document to everyone: each viewer creates their own short-lived link.
  useEffect(() => {
    if (!share?.path) { setShareUrl(''); return; }
    supabase.storage.from('materials').createSignedUrl(share.path, 3600).then(({ data, error }) => {
      if (error) return setNotice(error.message);
      setShareUrl(data.signedUrl);
    });
    setStage('doc');
  }, [share?.path]);

  useEffect(() => {
    if (!share) setStage((s) => (s === 'doc' ? 'video' : s));
  }, [share]);

  async function join() {
    if (!liveClass?.room_id) return;
    setBusy(true);
    setNotice('');
    try {
      const r = new Classroom({
        roomId: liveClass.room_id,
        name: profile?.full_name || (isStaff ? 'Teacher' : 'Student'),
        role: profile?.role,
        onUpdate: (u) => { setRoom(u); if (u.local) setUi(u.local); },
        onChat: setMessages,
        onBoard: setStrokes,
        onShare: setShare,
        onNotice: setNotice,
        onReaction: (rx) => {
          const id = `${Date.now()}-${Math.random()}`;
          setReactions((list) => [...list, { id, emoji: rx.emoji, name: rx.name }]);
          setTimeout(() => setReactions((list) => list.filter((x) => x.id !== id)), 3000);
        },
        onRemoved: (msg) => { leave(); setNotice(msg); },
      });
      roomRef.current = r;
      await r.start();
      setJoined(true);
      const { data: auth } = await supabase.auth.getUser();
      attendanceRef.current = { classId: liveClass.id, studentId: auth.user.id };
      // Attendance: record the join. Ignored if the database policy does not allow it.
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
    if (attendanceRef.current) {
      // Record when this person left, so attendance duration is accurate.
      supabase.from('class_attendance').update({ left_at: new Date().toISOString() })
        .eq('class_id', attendanceRef.current.classId).eq('student_id', attendanceRef.current.studentId).then(() => {});
      attendanceRef.current = null;
    }
    setJoined(false);
    setRoom({ local: null, remote: [], count: 0, quality: 'good', waiting: [], room: { locked: false, waiting: false }, polls: [] });
    setShare(null);
  }

  const r = () => roomRef.current;

  async function toggleScreen() {
    try {
      if (ui.screen) await r().stopScreenShare();
      else await r().startScreenShare();
    } catch (err) {
      setNotice(err.message || 'Screen sharing was cancelled.');
    }
  }

  function fullScreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else stageRef.current?.requestFullscreen?.();
  }

  async function openPicker() {
    if (!liveClass?.course_id) return;
    const { data } = await supabase.from('materials').select('id, title, file_url')
      .eq('course_id', liveClass.course_id).eq('kind', 'pdf').order('position');
    setPdfs(data ?? []);
    setPickerOpen(true);
  }

  function sendChat(e) {
    e.preventDefault();
    const t = text.trim();
    if (!t || !r()) return;
    r().sendChat(t, to || null);
    setText('');
  }

  function createPoll(e) {
    e.preventDefault();
    const options = pollOpts.split(',').map((s) => s.trim()).filter(Boolean);
    if (!pollQ.trim() || options.length < 2) return setNotice('A poll needs a question and at least two options, separated by commas.');
    r().startPoll(pollQ.trim(), options);
    setPollQ('');
    setPollOpts('');
  }

  if (denied) return <section className="container section"><p>You do not have access to this class, or it does not exist.</p></section>;
  if (!liveClass) return <p className="container section">Loading...</p>;

  const everyone = [
    { id: 'me', name: `${room.local?.name || 'You'} (you)`, stream: room.local?.stream, ...ui, muted: true },
    ...room.remote,
  ];
  const sharer = room.remote.find((p) => p.screen);
  const focusPerson = room.remote.find((p) => p.isStaff) || room.remote[0] || everyone[0];
  const [qLabel, qColor] = QUALITY[room.quality] ?? QUALITY.good;
  const nameOf = (id) => everyone.find((p) => p.id === id)?.name || room.remote.find((p) => p.id === id)?.name || 'Participant';

  return (
    <section style={shell}>
      <header style={topBar}>
        <div>
          <div style={{ fontWeight: 800 }}>{liveClass.title}</div>
          <div style={{ fontSize: 13, opacity: 0.7 }}>{new Date(liveClass.starts_at).toLocaleString()} · {liveClass.duration_minutes} min</div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={badge('#E8A33D', '#1C1B19', true)}>{joined ? 'LIVE' : 'NOT JOINED'}</span>
          {joined && <span style={badge(qColor, '#FFFFFF', true)}>{qLabel}</span>}
          <span style={{ fontSize: 13, opacity: 0.8 }}>{joined ? room.count : 0} in the room</span>
          {isStaff && <Link to="/admin" style={outlineBtn}>Admin view</Link>}
        </div>
      </header>

      {!joined && (
        <div style={{ padding: 32, display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'flex-start', maxWidth: 640 }}>
          <p style={{ opacity: 0.85 }}>Your camera and microphone are used only inside this classroom. Nothing is recorded.</p>
          <button style={primaryBtn} onClick={join} disabled={busy}>{busy ? 'Connecting...' : isStaff ? 'Start or join class' : 'Join class'}</button>
          <Link to="/dashboard" style={{ fontSize: 14, opacity: 0.8 }}>Back to dashboard</Link>
        </div>
      )}

      {joined && (
        <div style={body}>
          <div style={stageCol}>
            <div ref={stageRef} style={stageBox}>
              {stage === 'video' && (
                <div style={{ width: '100%', height: '100%', position: 'relative', display: 'flex' }}>
                  {sharer
                    ? <Tile stream={sharer.stream} name={sharer.name} screen big mic={sharer.mic} />
                    : focus
                      ? (
                        <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', gap: 8, padding: 10, boxSizing: 'border-box' }}>
                          <div style={{ flex: 1, minHeight: 0 }}>
                            <Tile stream={focusPerson?.stream} name={focusPerson?.name} big mic={focusPerson?.mic} cam={focusPerson?.cam} hand={focusPerson?.hand} muted={focusPerson?.id === 'me'} />
                          </div>
                          <div style={{ display: 'flex', gap: 8, overflowX: 'auto' }}>
                            {everyone.filter((p) => p.id !== focusPerson?.id).map((p) => (
                              <div key={p.id} style={{ width: 170, flex: '0 0 170px' }}>
                                <Tile stream={p.stream} name={p.name} mic={p.mic} cam={p.cam} hand={p.hand} muted={p.muted} />
                              </div>
                            ))}
                          </div>
                        </div>
                      )
                      : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, padding: 12, width: '100%', boxSizing: 'border-box', alignContent: 'center' }}>
                          {everyone.map((p) => (
                            <Tile key={p.id} stream={p.stream} name={p.name} mic={p.mic} cam={p.cam} hand={p.hand} muted={p.muted} />
                          ))}
                        </div>
                      )}
                  {/* Floating reactions */}
                  <div style={{ position: 'absolute', right: 16, top: 12, display: 'flex', flexDirection: 'column', gap: 6, pointerEvents: 'none' }}>
                    {reactions.map((x) => (
                      <span key={x.id} style={{ fontSize: 28, textAlign: 'right' }}>{x.emoji} <span style={{ fontSize: 12 }}>{x.name}</span></span>
                    ))}
                  </div>
                </div>
              )}

              {stage === 'board' && (
                <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
                  <div style={{ display: 'flex', gap: 8, padding: 8, background: '#1F1E1C', alignItems: 'center', flexWrap: 'wrap' }}>
                    {COLORS.map((c) => (
                      <button key={c} onClick={() => setColor(c)} aria-label={`Pen ${c}`}
                        style={{ width: 26, height: 26, borderRadius: 13, background: c, border: color === c ? '3px solid #E8A33D' : '1px solid #3A3935', cursor: 'pointer' }} />
                    ))}
                    <span style={{ flex: 1 }} />
                    <button style={smallBtn} onClick={() => r().clearBoard()}>Clear board</button>
                  </div>
                  <div style={{ flex: 1, minHeight: 0 }}>
                    <Whiteboard strokes={strokes} color={color} onStroke={(s) => r().sendStroke(s)} />
                  </div>
                </div>
              )}

              {stage === 'doc' && (
                <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
                  <div style={{ display: 'flex', gap: 8, padding: 8, background: '#1F1E1C', alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 13 }}>Presentation: {share?.title}</span>
                    <span style={{ flex: 1 }} />
                    {isStaff && share && (
                      <>
                        <button style={smallBtn} onClick={() => r().setSharePage(Math.max(1, (share.page || 1) - 1))}>Previous</button>
                        <span style={{ fontSize: 13 }}>Page {share.page}</span>
                        <button style={smallBtn} onClick={() => r().setSharePage((share.page || 1) + 1)}>Next</button>
                        <button style={smallBtn} onClick={() => r().stopShare()}>Stop presenting</button>
                      </>
                    )}
                  </div>
                  <div style={{ flex: 1, minHeight: 0, background: '#FCFBF8' }}>
                    {shareUrl
                      ? <iframe title="Shared document" src={`${shareUrl}#page=${share?.page || 1}`} style={{ width: '100%', height: '100%', border: 0 }} />
                      : <p style={{ padding: 20, color: '#1C1B19' }}>Loading the document...</p>}
                  </div>
                </div>
              )}
            </div>

            {/* Thumbnails of everyone when the stage shows a document or board */}
            {stage !== 'video' && (
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: '0 4px' }}>
                {everyone.map((p) => (
                  <div key={p.id} style={{ width: 170, flex: '0 0 170px' }}>
                    <Tile stream={p.stream} name={p.name} mic={p.mic} cam={p.cam} hand={p.hand} muted={p.muted} />
                  </div>
                ))}
              </div>
            )}

            <div style={controls}>
              <button style={ctrl(!ui.mic)} onClick={() => r().toggleMic()}>{ui.mic ? 'Mic on' : 'Mic off'}</button>
              <button style={ctrl(!ui.cam)} onClick={() => r().toggleCamera()}>{ui.cam ? 'Camera on' : 'Camera off'}</button>
              {isStaff && <button style={ctrl(ui.screen)} onClick={toggleScreen}>{ui.screen ? 'Stop sharing' : 'Share screen'}</button>}
              {isStaff && <button style={ctrl(false)} onClick={openPicker}>Presentation</button>}
              <button style={ctrl(stage === 'board')} onClick={() => setStage(stage === 'board' ? 'video' : 'board')}>Whiteboard</button>
              <button style={ctrl(focus)} onClick={() => setFocus(!focus)}>{focus ? 'Gallery view' : 'Speaker view'}</button>
              <button style={ctrl(false)} onClick={fullScreen}>Full screen</button>
              <button style={ctrl(ui.hand)} onClick={() => r().toggleHand()}>{ui.hand ? 'Lower hand' : 'Raise hand'}</button>
              {stage !== 'video' && <button style={ctrl(false)} onClick={() => setStage('video')}>Back to video</button>}
              <button style={leaveBtn} onClick={leave}>Leave</button>
            </div>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
              {EMOJI.map((e) => (
                <button key={e} style={{ ...smallBtn, fontSize: 20 }} onClick={() => r().sendReaction(e)} aria-label={`Send ${e}`}>{e}</button>
              ))}
            </div>

            {isStaff && (
              <div style={{ ...card, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <strong style={{ fontSize: 13 }}>Host controls</strong>
                <button style={ctrl(room.room.waiting)} onClick={() => r().setRoomSetting('waiting', !room.room.waiting)}>
                  {room.room.waiting ? 'Waiting room on' : 'Waiting room off'}
                </button>
                <button style={ctrl(room.room.locked)} onClick={() => r().setRoomSetting('locked', !room.room.locked)}>
                  {room.room.locked ? 'Room locked' : 'Lock room'}
                </button>
                <button style={smallBtn} onClick={() => r().sendControl('all', 'mute')}>Mute everyone</button>
              </div>
            )}

            {pickerOpen && (
              <div style={{ ...card }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>Choose a PDF or exported slides</strong>
                  <button style={smallBtn} onClick={() => setPickerOpen(false)}>Close</button>
                </div>
                <p style={{ fontSize: 13, opacity: 0.75, margin: '6px 0' }}>Export PowerPoint slides as PDF (File → Export → PDF), upload the PDF to course materials, then share it here.</p>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {pdfs.map((m) => (
                    <li key={m.id} style={{ margin: '6px 0' }}>
                      <button style={smallBtn} onClick={() => { r().startShare(m.file_url, m.title); setPickerOpen(false); }}>{m.title}</button>
                    </li>
                  ))}
                  {!pdfs.length && <li>No PDF materials for this course yet.</li>}
                </ul>
              </div>
            )}
          </div>

          <aside style={sidePanel}>
            <div style={{ display: 'flex', gap: 6, padding: 12, borderBottom: '1px solid #2B2A27', flexWrap: 'wrap' }}>
              {['chat', 'people', 'polls', 'notes'].map((p) => (
                <button key={p} onClick={() => setPanel(p)} style={tab(panel === p)}>
                  {p === 'chat' ? 'Chat' : p === 'people' ? `Participants (${room.count})` : p === 'polls' ? 'Polls' : 'Notes'}
                </button>
              ))}
            </div>

            {panel === 'chat' && (
              <>
                <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {messages.map((m, i) => (
                    <div key={i} style={{ fontSize: 14 }}>
                      <b>{m.name}</b>{m.to ? <span style={{ fontSize: 12, color: '#E8A33D' }}> → {nameOf(m.to)} (private)</span> : null}{' '}
                      <span style={{ opacity: 0.6, fontSize: 12 }}>{new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      <div style={{ opacity: 0.9 }}>{m.text}</div>
                    </div>
                  ))}
                  {!messages.length && <p style={{ opacity: 0.6, fontSize: 14 }}>No messages yet.</p>}
                </div>
                <form onSubmit={sendChat} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderTop: '1px solid #2B2A27' }}>
                  <select value={to} onChange={(e) => setTo(e.target.value)} style={inputStyle}>
                    <option value="">Send to everyone</option>
                    {room.remote.map((p) => <option key={p.id} value={p.id}>Private to {p.name}</option>)}
                  </select>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message" style={inputStyle} />
                    <button style={primaryBtnSmall}>Send</button>
                  </div>
                </form>
              </>
            )}

            {panel === 'people' && (
              <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto' }}>
                {isStaff && room.waiting.length > 0 && (
                  <div style={card}>
                    <strong>Waiting to join ({room.waiting.length})</strong>
                    {room.waiting.map((w) => (
                      <div key={w.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 8 }}>
                        <span>{w.name}</span>
                        <span style={{ display: 'flex', gap: 6 }}>
                          <button style={smallBtn} onClick={() => r().admit(w.id)}>Admit</button>
                          <button style={smallBtn} onClick={() => r().deny(w.id)}>Deny</button>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {everyone.map((p) => (
                  <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 14 }}>
                    <span>{p.name}{p.isStaff ? ' · host' : ''}</span>
                    <span style={{ display: 'flex', gap: 6, alignItems: 'center', opacity: 0.85, flexWrap: 'wrap' }}>
                      {p.hand ? 'Hand raised' : ''} {p.mic === false ? 'Muted' : ''}
                      {isStaff && p.id !== 'me' && (
                        <>
                          <button style={smallBtn} onClick={() => r().sendControl(p.id, 'request-unmute')}>Ask to unmute</button>
                          <button style={smallBtn} onClick={() => r().sendControl(p.id, 'mute')}>Mute</button>
                          <button style={smallBtn} onClick={() => r().sendControl(p.id, 'remove')}>Remove</button>
                        </>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {panel === 'polls' && (
              <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto' }}>
                {isStaff && (
                  <form onSubmit={createPoll} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <input value={pollQ} onChange={(e) => setPollQ(e.target.value)} placeholder="Question" style={inputStyle} />
                    <input value={pollOpts} onChange={(e) => setPollOpts(e.target.value)} placeholder="Options, separated by commas" style={inputStyle} />
                    <button style={primaryBtnSmall}>Start poll</button>
                  </form>
                )}
                {room.polls.map((p) => {
                  const total = p.tally.reduce((a, b) => a + b, 0) || 1;
                  return (
                    <div key={p.id} style={card}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <strong>{p.question}</strong>
                        {isStaff && !p.closed && <button style={smallBtn} onClick={() => r().closePoll(p.id)}>Close</button>}
                      </div>
                      {p.options.map((opt, i) => (
                        <div key={i} style={{ marginTop: 8 }}>
                          <button style={{ ...smallBtn, width: '100%', textAlign: 'left' }} disabled={p.closed} onClick={() => r().votePoll(p.id, i)}>{opt}</button>
                          <div style={{ height: 6, borderRadius: 4, background: '#2B2A27', marginTop: 4 }}>
                            <div style={{ width: `${(p.tally[i] / total) * 100}%`, height: '100%', background: '#E8A33D', borderRadius: 4 }} />
                          </div>
                          <span style={{ fontSize: 12, opacity: 0.7 }}>{p.tally[i]} vote(s)</span>
                        </div>
                      ))}
                      {p.closed && <p style={{ fontSize: 12, opacity: 0.7 }}>Poll closed.</p>}
                    </div>
                  );
                })}
                {!room.polls.length && <p style={{ opacity: 0.6, fontSize: 14 }}>No polls yet.</p>}
              </div>
            )}

            {panel === 'notes' && (
              <div style={{ padding: 14, flex: 1, display: 'flex', flexDirection: 'column' }}>
                <p style={{ fontSize: 13, opacity: 0.7, margin: '0 0 8px' }}>Only you can see these notes. They are not saved.</p>
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} style={{ ...inputStyle, flex: 1, minHeight: 240, resize: 'vertical' }} />
              </div>
            )}
          </aside>
        </div>
      )}

      {notice && <p style={{ padding: '0 22px', color: '#E8A33D' }}>{notice}</p>}
    </section>
  );
}

const shell = { background: '#141413', color: '#F7F5F0', minHeight: '100vh', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif", boxSizing: 'border-box' };
const topBar = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 22px', gap: 12, flexWrap: 'wrap', borderBottom: '1px solid #2B2A27' };
const body = { display: 'flex', flexWrap: 'wrap', minHeight: 'calc(100vh - 80px)' };
const stageCol = { flex: '999 1 620px', minWidth: 0, padding: 18, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 12 };
const stageBox = { flex: 1, minHeight: 440, background: '#1F1E1C', borderRadius: 18, overflow: 'hidden', display: 'flex', alignItems: 'stretch', justifyContent: 'center' };
const sidePanel = { flex: '0 0 340px', maxWidth: '100%', borderLeft: '1px solid #2B2A27', display: 'flex', flexDirection: 'column', minHeight: 520, boxSizing: 'border-box' };
const controls = { display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' };
const card = { background: '#1F1E1C', borderRadius: 12, padding: 14, border: '1px solid #2B2A27', display: 'flex', flexDirection: 'column', gap: 4 };
const inputStyle = { flex: 1, minWidth: 0, padding: 12, borderRadius: 10, border: '1px solid #3A3935', background: '#1F1E1C', color: '#F7F5F0', font: 'inherit' };
const tile = { position: 'relative', aspectRatio: '16 / 9', background: '#0F0E0D', borderRadius: 14, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'center' };
const tileFoot = { position: 'absolute', left: 8, right: 8, bottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, fontSize: 12, flexWrap: 'wrap' };
const avatar = { width: 64, height: 64, borderRadius: 32, background: '#0F4C5C', color: '#E8A33D', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, fontWeight: 800, margin: 'auto' };

function badge(bg, fg = '#F7F5F0', big = false) {
  return { background: bg, color: fg, borderRadius: 999, padding: big ? '5px 10px' : '3px 8px', fontWeight: 800, fontSize: big ? 12 : 11 };
}

function ctrl(active) {
  return { padding: '13px 16px', background: active ? '#E8A33D' : '#2B2A27', color: active ? '#1C1B19' : '#F7F5F0', border: 0, borderRadius: 12, fontWeight: 700, cursor: 'pointer', font: 'inherit' };
}

const leaveBtn = { padding: '13px 16px', background: '#8B2C22', color: '#F7F5F0', border: 0, borderRadius: 12, fontWeight: 800, cursor: 'pointer', font: 'inherit' };
const primaryBtn = { padding: '14px 22px', background: '#E8A33D', color: '#1C1B19', border: 0, borderRadius: 12, fontWeight: 800, cursor: 'pointer', font: 'inherit' };
const primaryBtnSmall = { padding: '12px 14px', background: '#E8A33D', color: '#1C1B19', border: 0, borderRadius: 10, fontWeight: 800, cursor: 'pointer', font: 'inherit' };
const smallBtn = { padding: '7px 10px', background: '#2B2A27', color: '#F7F5F0', border: 0, borderRadius: 8, cursor: 'pointer', font: 'inherit', fontSize: 13 };
const outlineBtn = { fontSize: 13, padding: '7px 12px', border: '1px solid #3A3935', borderRadius: 8, color: '#F7F5F0', textDecoration: 'none' };
function tab(active) {
  return { padding: '8px 12px', background: active ? '#E8A33D' : 'transparent', color: active ? '#1C1B19' : '#F7F5F0', border: 0, borderRadius: 8, fontWeight: active ? 800 : 500, cursor: 'pointer', font: 'inherit', fontSize: 14 };
}
