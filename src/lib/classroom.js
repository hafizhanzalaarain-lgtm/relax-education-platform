import { supabase } from './supabase.js';

// In-house classroom: browser-to-browser WebRTC (mesh) with Supabase Realtime for signaling and room events.
// Chat, whiteboard, document sharing, polls, reactions, waiting room and host controls run over the same channel.
// No third-party meeting service. STUN helps peers find each other; TURN (coturn) and an SFU are Phase 2b.
const ICE_SERVERS = {
  iceServers: (import.meta.env.VITE_STUN_URLS ?? 'stun:stun.l.google.com:19302')
    .split(',')
    .map((url) => ({ urls: url.trim() })),
};

const STAFF = ['super_admin', 'admin', 'teacher'];

export class Classroom {
  constructor({ roomId, name, role, onUpdate, onChat, onBoard, onShare, onRemoved, onNotice, onReaction }) {
    this.roomId = roomId;
    this.name = name || 'Participant';
    this.isStaff = STAFF.includes(role);
    this.id = crypto.randomUUID();
    this.joinedAt = Date.now();
    this.admitted = this.isStaff; // staff enter directly; students wait to be admitted

    this.onUpdate = onUpdate;     // { local, remote, count, quality, waiting, room, polls }
    this.onChat = onChat;
    this.onBoard = onBoard;
    this.onShare = onShare;
    this.onRemoved = onRemoved;   // removed or denied: the page shows the message and leaves
    this.onNotice = onNotice;     // messages from the host
    this.onReaction = onReaction; // floating emoji

    this.peers = new Map();       // id -> { name, joinedAt, isStaff, pc, stream, pending, state }
    this.waiting = new Map();     // id -> name (staff only)
    this.room = { locked: false, waiting: false };
    this.messages = [];
    this.strokes = [];
    this.share = null;
    this.polls = new Map();       // id -> { id, question, options, votes: Map voter -> option, closed }
    this.quality = 'good';
    this.local = null;
    this.screenTrack = null;
    this.state = { mic: true, cam: true, hand: false, screen: false };
    this.channel = null;
    this.qualityTimer = null;
  }

  async start() {
    try {
      this.local = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    } catch {
      this.local = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.state.cam = false;
    }

    this.channel = supabase.channel(`classroom:${this.roomId}`, { config: { broadcast: { self: false } } });
    this.channel
      .on('broadcast', { event: 'signal' }, ({ payload }) => this.handleSignal(payload))
      .on('broadcast', { event: 'chat' }, ({ payload }) => this.handleChat(payload))
      .on('broadcast', { event: 'state' }, ({ payload }) => this.handleState(payload))
      .on('broadcast', { event: 'board' }, ({ payload }) => this.handleBoard(payload))
      .on('broadcast', { event: 'share' }, ({ payload }) => this.handleShare(payload))
      .on('broadcast', { event: 'control' }, ({ payload }) => this.handleControl(payload))
      .on('broadcast', { event: 'room' }, ({ payload }) => this.handleRoom(payload))
      .on('broadcast', { event: 'reaction' }, ({ payload }) => this.onReaction?.(payload))
      .on('broadcast', { event: 'poll' }, ({ payload }) => this.handlePoll(payload));

    await new Promise((resolve, reject) => {
      this.channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') resolve();
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(new Error('Could not reach the classroom signal channel.'));
      });
    });

    if (this.admitted) this.sendHello();
    else {
      // Students knock; a host admits them (or the room admits them directly if no waiting room is set).
      this.sendSignal({ kind: 'knock', name: this.name });
      this.onNotice?.('Waiting for the host to let you in.');
    }

    this.qualityTimer = setInterval(() => this.checkQuality(), 3000);
    this.emit();
  }

  sendHello() {
    this.sendSignal({ kind: 'hello', name: this.name, joinedAt: this.joinedAt, isStaff: this.isStaff, state: this.state });
  }

  sendSignal(payload) {
    this.channel?.send({ type: 'broadcast', event: 'signal', payload: { from: this.id, ...payload } });
  }

  handleSignal(msg) {
    if (!msg || msg.from === this.id) return;

    if (msg.kind === 'knock') {
      if (this.isStaff) this.handleKnock(msg);
      return;
    }

    if (msg.kind === 'hello') {
      const existing = this.peers.get(msg.from) ?? { pc: null, stream: null, pending: [] };
      Object.assign(existing, { name: msg.name, joinedAt: msg.joinedAt, isStaff: !!msg.isStaff, state: msg.state ?? {} });
      this.peers.set(msg.from, existing);
      // Each pair connects once: the newer participant makes the offer.
      if (msg.joinedAt > this.joinedAt && !existing.pc) this.connect(msg.from);
      this.emit();
      return;
    }

    if (msg.to !== this.id) return;
    if (msg.kind === 'offer') this.answer(msg.from, msg.name, msg.data);
    if (msg.kind === 'answer') this.completeAnswer(msg.from, msg.data);
    if (msg.kind === 'ice') this.addIce(msg.from, msg.data);
    if (msg.kind === 'bye') this.removePeer(msg.from);
  }

  // Host side of the waiting room.
  handleKnock(msg) {
    if (this.room.locked) {
      this.sendControl(msg.from, 'deny');
      return;
    }
    if (this.room.waiting) {
      this.waiting.set(msg.from, msg.name || 'Student');
      this.emit();
      return;
    }
    this.sendControl(msg.from, 'admit');
  }

  admit(id) {
    this.waiting.delete(id);
    this.sendControl(id, 'admit');
    this.emit();
  }

  deny(id) {
    this.waiting.delete(id);
    this.sendControl(id, 'deny');
    this.emit();
  }

  setRoomSetting(key, value) {
    this.room = { ...this.room, [key]: value };
    this.channel?.send({ type: 'broadcast', event: 'room', payload: { room: this.room } });
    this.emit();
  }

  handleRoom({ room }) {
    this.room = room;
    this.emit();
  }

  handleState({ from, state }) {
    const peer = this.peers.get(from);
    if (!peer) return;
    peer.state = state;
    this.emit();
  }

  handleChat(message) {
    // Private messages reach only the sender and the recipient.
    if (message.to && message.to !== this.id && message.from !== this.id) return;
    this.pushChat(message);
  }

  handleBoard(msg) {
    if (msg.type === 'clear') this.strokes = [];
    else if (msg.type === 'stroke') this.strokes = [...this.strokes, msg.stroke].slice(-5000);
    this.onBoard?.(this.strokes);
  }

  handleShare(msg) {
    if (msg.type === 'stop') this.share = null;
    else this.share = { path: msg.path, title: msg.title, page: msg.page ?? 1 };
    this.onShare?.(this.share);
  }

  handleControl({ from, target, action }) {
    if (target !== 'all' && target !== this.id) return;
    if (action === 'admit') {
      if (this.admitted) return;
      this.admitted = true;
      this.sendHello();
      this.onNotice?.('The host let you in.');
      return;
    }
    if (action === 'deny') {
      this.onRemoved?.('The host did not let you in.');
      return;
    }
    if (action === 'mute' && !this.isStaff) {
      const track = this.local?.getAudioTracks()[0];
      if (track) track.enabled = false;
      this.state.mic = false;
      this.broadcastState();
      return;
    }
    if (action === 'request-unmute' && !this.isStaff) {
      this.onNotice?.('The teacher asks you to unmute.');
      return;
    }
    if (action === 'remove') {
      this.onRemoved?.('The host removed you from the class.');
    }
  }

  handlePoll(msg) {
    if (msg.type === 'start') {
      this.polls.set(msg.id, { id: msg.id, question: msg.question, options: msg.options, votes: new Map(), closed: false });
    } else if (msg.type === 'vote') {
      this.polls.get(msg.id)?.votes.set(msg.from, msg.option);
    } else if (msg.type === 'close') {
      const p = this.polls.get(msg.id);
      if (p) p.closed = true;
    }
    this.emit();
  }

  sendControl(target, action) {
    this.channel?.send({ type: 'broadcast', event: 'control', payload: { from: this.id, target, action } });
  }

  createPeerConnection(id) {
    const peer = this.peers.get(id) ?? { name: 'Participant', joinedAt: 0, pending: [], state: {} };
    this.peers.set(id, peer);
    const pc = new RTCPeerConnection(ICE_SERVERS);
    peer.pc = pc;

    this.local?.getAudioTracks().forEach((t) => pc.addTrack(t, this.local));
    const video = this.outgoingVideo();
    if (video) pc.addTrack(video, new MediaStream([video]));

    pc.onicecandidate = (e) => {
      if (e.candidate) this.sendSignal({ kind: 'ice', to: id, data: e.candidate.toJSON() });
    };
    pc.ontrack = (e) => {
      peer.stream = e.streams[0] ?? new MediaStream([e.track]);
      this.emit();
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') this.reconnect(id);
      if (pc.connectionState === 'disconnected') {
        // Give the network a few seconds to recover before reconnecting.
        setTimeout(() => { if (this.peers.get(id)?.pc === pc && pc.connectionState !== 'connected') this.reconnect(id); }, 4000);
      }
      if (pc.connectionState === 'closed') this.emit();
    };
    return pc;
  }

  // Only the newer participant re-offers, so the two sides never race each other.
  reconnect(id) {
    const peer = this.peers.get(id);
    if (!peer) return;
    peer.pc?.close();
    peer.pc = null;
    peer.pending = [];
    if (this.joinedAt > peer.joinedAt) this.connect(id);
    this.emit();
  }

  async connect(id) {
    const pc = this.createPeerConnection(id);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.sendSignal({ kind: 'offer', to: id, name: this.name, data: pc.localDescription.toJSON() });
  }

  async answer(id, name, offer) {
    const peer = this.peers.get(id) ?? { joinedAt: 0, pending: [], state: {} };
    peer.name = name || peer.name || 'Participant';
    this.peers.set(id, peer);
    const pc = peer.pc ?? this.createPeerConnection(id);
    await pc.setRemoteDescription(offer);
    await this.flushIce(id);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    this.sendSignal({ kind: 'answer', to: id, data: pc.localDescription.toJSON() });
  }

  async completeAnswer(id, answer) {
    const pc = this.peers.get(id)?.pc;
    if (!pc) return;
    await pc.setRemoteDescription(answer);
    await this.flushIce(id);
  }

  async addIce(id, candidate) {
    const peer = this.peers.get(id);
    if (!peer?.pc) return;
    if (!peer.pc.remoteDescription) {
      peer.pending.push(candidate); // ICE can arrive before the description
      return;
    }
    await peer.pc.addIceCandidate(candidate).catch(() => {});
  }

  async flushIce(id) {
    const peer = this.peers.get(id);
    if (!peer?.pc) return;
    for (const c of peer.pending.splice(0)) await peer.pc.addIceCandidate(c).catch(() => {});
  }

  removePeer(id) {
    const peer = this.peers.get(id);
    if (!peer) return;
    peer.pc?.close();
    this.peers.delete(id);
    this.waiting.delete(id);
    this.emit();
  }

  // Network quality from the round-trip time of each connection (good under 150 ms, fair under 400 ms).
  async checkQuality() {
    let worst = 'good';
    for (const peer of this.peers.values()) {
      if (!peer.pc || peer.pc.connectionState !== 'connected') continue;
      const stats = await peer.pc.getStats().catch(() => null);
      if (!stats) continue;
      stats.forEach((s) => {
        if (s.type === 'candidate-pair' && s.nominated && s.currentRoundTripTime != null) {
          const ms = s.currentRoundTripTime * 1000;
          const level = ms < 150 ? 'good' : ms < 400 ? 'fair' : 'poor';
          if (level === 'poor' || (level === 'fair' && worst === 'good')) worst = level;
        }
      });
    }
    if (worst !== this.quality) {
      this.quality = worst;
      this.emit();
    }
  }

  broadcastState() {
    this.channel?.send({ type: 'broadcast', event: 'state', payload: { from: this.id, state: this.state } });
    this.emit();
  }

  toggleMic() {
    const track = this.local?.getAudioTracks()[0];
    if (track) track.enabled = !track.enabled;
    this.state.mic = track?.enabled ?? false;
    this.broadcastState();
    return this.state.mic;
  }

  toggleCamera() {
    const track = this.local?.getVideoTracks()[0];
    if (track) track.enabled = !track.enabled;
    this.state.cam = track?.enabled ?? false;
    this.broadcastState();
    return this.state.cam;
  }

  toggleHand() {
    this.state.hand = !this.state.hand;
    this.broadcastState();
    return this.state.hand;
  }

  // The video track this person sends: the screen while sharing, otherwise the camera.
  outgoingVideo() {
    return this.screenTrack ?? this.local?.getVideoTracks()[0] ?? null;
  }

  // Screen sharing replaces the outgoing video for everyone, then reverts to the camera on stop.
  async startScreenShare() {
    const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    this.screenTrack = display.getVideoTracks()[0];
    this.screenTrack.onended = () => this.stopScreenShare();
    await this.replaceOutgoingVideo();
    this.state.screen = true;
    this.broadcastState();
  }

  async stopScreenShare() {
    this.screenTrack?.stop();
    this.screenTrack = null;
    await this.replaceOutgoingVideo();
    this.state.screen = false;
    this.broadcastState();
  }

  async replaceOutgoingVideo() {
    const track = this.outgoingVideo();
    for (const peer of this.peers.values()) {
      const sender = peer.pc?.getSenders().find((s) => s.track?.kind === 'video' || !s.track);
      if (sender) await sender.replaceTrack(track).catch(() => {});
    }
    this.emit();
  }

  // Whiteboard: strokes are normalized (0 to 1) so they draw the same at any size.
  sendStroke(stroke) {
    this.strokes = [...this.strokes, stroke].slice(-5000);
    this.onBoard?.(this.strokes);
    this.channel?.send({ type: 'broadcast', event: 'board', payload: { type: 'stroke', stroke } });
  }

  clearBoard() {
    this.strokes = [];
    this.onBoard?.(this.strokes);
    this.channel?.send({ type: 'broadcast', event: 'board', payload: { type: 'clear' } });
  }

  // Document or slide sharing: viewers open the file from storage themselves.
  startShare(path, title) {
    this.share = { path, title, page: 1 };
    this.channel?.send({ type: 'broadcast', event: 'share', payload: { type: 'start', path, title, page: 1 } });
    this.onShare?.(this.share);
  }

  setSharePage(page) {
    if (!this.share) return;
    this.share = { ...this.share, page };
    this.channel?.send({ type: 'broadcast', event: 'share', payload: { type: 'start', ...this.share } });
    this.onShare?.(this.share);
  }

  stopShare() {
    this.share = null;
    this.channel?.send({ type: 'broadcast', event: 'share', payload: { type: 'stop' } });
    this.onShare?.(null);
  }

  // Chat: to = null for everyone, or a participant id for a private message.
  sendChat(text, to = null) {
    const message = { from: this.id, name: this.name, text, at: Date.now(), to };
    this.channel?.send({ type: 'broadcast', event: 'chat', payload: message });
    this.pushChat(message);
  }

  pushChat(message) {
    this.messages = [...this.messages, message].slice(-200);
    this.onChat?.(this.messages);
  }

  sendReaction(emoji) {
    const payload = { from: this.id, name: this.name, emoji };
    this.channel?.send({ type: 'broadcast', event: 'reaction', payload });
    this.onReaction?.(payload);
  }

  // Polls: staff create and close; everyone votes once (a new vote replaces the old one).
  startPoll(question, options) {
    const id = crypto.randomUUID();
    const msg = { type: 'start', id, question, options };
    this.handlePoll(msg);
    this.channel?.send({ type: 'broadcast', event: 'poll', payload: msg });
  }

  votePoll(id, option) {
    const msg = { type: 'vote', id, from: this.id, option };
    this.handlePoll(msg);
    this.channel?.send({ type: 'broadcast', event: 'poll', payload: msg });
  }

  closePoll(id) {
    const msg = { type: 'close', id };
    this.handlePoll(msg);
    this.channel?.send({ type: 'broadcast', event: 'poll', payload: msg });
  }

  emit() {
    const remote = [...this.peers.entries()].map(([id, p]) => ({
      id, name: p.name, stream: p.stream, isStaff: !!p.isStaff,
      mic: p.state?.mic ?? true, cam: p.state?.cam ?? true,
      hand: !!p.state?.hand, screen: !!p.state?.screen,
    }));
    const video = this.screenTrack ?? this.local?.getVideoTracks()[0];
    const localStream = this.local ? new MediaStream([...(video ? [video] : []), ...this.local.getAudioTracks()]) : null;
    this.onUpdate?.({
      local: { stream: localStream, ...this.state, name: this.name, isStaff: this.isStaff },
      remote,
      count: remote.length + 1,
      quality: this.quality,
      waiting: [...this.waiting.entries()].map(([id, name]) => ({ id, name })),
      room: this.room,
      polls: [...this.polls.values()].map((p) => ({ ...p, tally: this.tally(p) })),
    });
  }

  tally(p) {
    const counts = p.options.map(() => 0);
    for (const option of p.votes.values()) if (counts[option] != null) counts[option] += 1;
    return counts;
  }

  leave() {
    clearInterval(this.qualityTimer);
    this.sendSignal({ kind: 'bye' });
    for (const peer of this.peers.values()) peer.pc?.close();
    this.peers.clear();
    this.screenTrack?.stop();
    this.local?.getTracks().forEach((t) => t.stop());
    this.channel?.unsubscribe();
    this.local = null;
  }
}
