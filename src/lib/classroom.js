import { supabase } from './supabase.js';

// In-house classroom: browser-to-browser WebRTC (mesh) with Supabase Realtime for signaling,
// chat, whiteboard, document/slide sharing and room state. No third-party meeting service.
// STUN helps peers find each other; a TURN server (coturn) is needed behind strict firewalls (Phase 2b).
const ICE_SERVERS = {
  iceServers: (import.meta.env.VITE_STUN_URLS ?? 'stun:stun.l.google.com:19302')
    .split(',')
    .map((url) => ({ urls: url.trim() })),
};

export class Classroom {
  constructor({ roomId, name, onUpdate, onChat, onBoard, onShare, onRemoved }) {
    this.roomId = roomId;
    this.onRemoved = onRemoved; // called when a teacher removes this person from the room
    this.name = name || 'Participant';
    this.id = crypto.randomUUID();
    this.joinedAt = Date.now();
    this.onUpdate = onUpdate;   // { local, remote, count }
    this.onChat = onChat;       // chat messages
    this.onBoard = onBoard;     // whiteboard strokes
    this.onShare = onShare;     // shared document { path, title, page }
    this.peers = new Map();     // id -> { name, joinedAt, pc, stream, pending, state }
    this.messages = [];
    this.strokes = [];
    this.share = null;
    this.local = null;          // camera + mic stream
    this.screenTrack = null;
    this.state = { mic: true, cam: true, hand: false, screen: false };
    this.channel = null;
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
      .on('broadcast', { event: 'chat' }, ({ payload }) => this.pushChat(payload))
      .on('broadcast', { event: 'state' }, ({ payload }) => this.handleState(payload))
      .on('broadcast', { event: 'board' }, ({ payload }) => this.handleBoard(payload))
      .on('broadcast', { event: 'share' }, ({ payload }) => this.handleShare(payload))
      .on('broadcast', { event: 'control' }, ({ payload }) => this.handleControl(payload));

    await new Promise((resolve, reject) => {
      this.channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') resolve();
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(new Error('Could not reach the classroom signal channel.'));
      });
    });

    this.sendSignal({ kind: 'hello', name: this.name, joinedAt: this.joinedAt, state: this.state });
    this.emit();
  }

  sendSignal(payload) {
    this.channel?.send({ type: 'broadcast', event: 'signal', payload: { from: this.id, ...payload } });
  }

  handleSignal(msg) {
    if (!msg || msg.from === this.id) return;

    if (msg.kind === 'hello') {
      const existing = this.peers.get(msg.from) ?? { pc: null, stream: null, pending: [] };
      Object.assign(existing, { name: msg.name, joinedAt: msg.joinedAt, state: msg.state ?? {} });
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

  handleState({ from, state }) {
    const peer = this.peers.get(from);
    if (!peer) return;
    peer.state = state;
    this.emit();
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

  // Teacher controls. Only staff send these; each participant applies the ones aimed at them.
  sendControl(target, action) {
    this.channel?.send({ type: 'broadcast', event: 'control', payload: { from: this.id, target, action } });
  }

  handleControl({ target, action }) {
    if (target !== 'all' && target !== this.id) return;
    if (action === 'mute') {
      const track = this.local?.getAudioTracks()[0];
      if (track) track.enabled = false;
      this.state.mic = false;
      this.broadcastState();
    }
    if (action === 'remove') {
      this.onRemoved?.();
    }
  }

  // The video track this person sends: the screen while sharing, otherwise the camera.
  outgoingVideo() {
    return this.screenTrack ?? this.local?.getVideoTracks()[0] ?? null;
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
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.removePeer(id);
    };
    return pc;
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
    this.emit();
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

  sendChat(text) {
    const message = { from: this.id, name: this.name, text, at: Date.now() };
    this.channel?.send({ type: 'broadcast', event: 'chat', payload: message });
    this.pushChat(message);
  }

  pushChat(message) {
    this.messages = [...this.messages, message].slice(-200);
    this.onChat?.(this.messages);
  }

  emit() {
    const remote = [...this.peers.entries()].map(([id, p]) => ({
      id, name: p.name, stream: p.stream, mic: p.state?.mic ?? true, cam: p.state?.cam ?? true,
      hand: !!p.state?.hand, screen: !!p.state?.screen,
    }));
    const video = this.screenTrack ?? this.local?.getVideoTracks()[0];
    const localStream = this.local ? new MediaStream([...(video ? [video] : []), ...this.local.getAudioTracks()]) : null;
    this.onUpdate?.({
      local: { stream: localStream, ...this.state, name: this.name },
      remote,
      count: remote.length + 1,
    });
  }

  leave() {
    this.sendSignal({ kind: 'bye' });
    for (const peer of this.peers.values()) peer.pc?.close();
    this.peers.clear();
    this.screenTrack?.stop();
    this.local?.getTracks().forEach((t) => t.stop());
    this.channel?.unsubscribe();
    this.local = null;
  }
}
