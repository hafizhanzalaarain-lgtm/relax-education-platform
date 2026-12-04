import { supabase } from './supabase.js';

// In-house classroom: browser-to-browser WebRTC (mesh) with Supabase Realtime for signaling.
// No third-party meeting service. STUN helps peers find each other; a TURN server (coturn)
// is needed for users behind strict firewalls and is planned for Phase 2b.
const ICE_SERVERS = {
  iceServers: (import.meta.env.VITE_STUN_URLS ?? 'stun:stun.l.google.com:19302')
    .split(',')
    .map((url) => ({ urls: url.trim() })),
};

export class Classroom {
  constructor({ roomId, name, onUpdate, onChat }) {
    this.roomId = roomId;
    this.name = name || 'Participant';
    this.id = crypto.randomUUID();
    this.joinedAt = Date.now();
    this.onUpdate = onUpdate; // called with the participant list
    this.onChat = onChat;     // called with the chat messages
    this.peers = new Map();   // id -> { name, joinedAt, pc, stream, pending: [] }
    this.messages = [];
    this.local = null;
    this.channel = null;
  }

  async start() {
    try {
      this.local = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    } catch {
      // No camera available or permission refused: join with audio only.
      this.local = await navigator.mediaDevices.getUserMedia({ audio: true });
    }

    this.channel = supabase.channel(`classroom:${this.roomId}`, { config: { broadcast: { self: false } } });
    this.channel
      .on('broadcast', { event: 'signal' }, ({ payload }) => this.handleSignal(payload))
      .on('broadcast', { event: 'chat' }, ({ payload }) => this.pushChat(payload));

    await new Promise((resolve, reject) => {
      this.channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') resolve();
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(new Error('Could not reach the classroom signal channel.'));
      });
    });

    this.sendSignal({ kind: 'hello', name: this.name, joinedAt: this.joinedAt });
    this.emit();
  }

  sendSignal(payload) {
    this.channel?.send({ type: 'broadcast', event: 'signal', payload: { from: this.id, ...payload } });
  }

  handleSignal(msg) {
    if (!msg || msg.from === this.id) return;

    if (msg.kind === 'hello') {
      if (!this.peers.has(msg.from)) {
        this.peers.set(msg.from, { name: msg.name, joinedAt: msg.joinedAt, pc: null, stream: null, pending: [] });
      }
      // Rule so each pair connects only once: the newer participant makes the offer.
      if (msg.joinedAt > this.joinedAt) this.connect(msg.from);
      this.emit();
      return;
    }

    if (msg.to !== this.id) return;

    if (msg.kind === 'offer') this.answer(msg.from, msg.name, msg.data);
    if (msg.kind === 'answer') this.completeAnswer(msg.from, msg.data);
    if (msg.kind === 'ice') this.addIce(msg.from, msg.data);
    if (msg.kind === 'bye') this.removePeer(msg.from);
  }

  createPeerConnection(id) {
    const peer = this.peers.get(id) ?? { name: 'Participant', joinedAt: 0, pending: [] };
    this.peers.set(id, peer);
    const pc = new RTCPeerConnection(ICE_SERVERS);
    peer.pc = pc;
    this.local.getTracks().forEach((track) => pc.addTrack(track, this.local));

    pc.onicecandidate = (e) => {
      if (e.candidate) this.sendSignal({ kind: 'ice', to: id, data: e.candidate.toJSON() });
    };
    pc.ontrack = (e) => {
      peer.stream = e.streams[0];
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
    if (!this.peers.get(id)?.pc) {
      const peer = this.peers.get(id) ?? { joinedAt: 0, pending: [] };
      peer.name = name || peer.name || 'Participant';
      this.peers.set(id, peer);
    }
    const pc = this.peers.get(id).pc ?? this.createPeerConnection(id);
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

  sendChat(text) {
    const message = { from: this.id, name: this.name, text, at: Date.now() };
    this.channel?.send({ type: 'broadcast', event: 'chat', payload: message });
    this.pushChat(message);
  }

  pushChat(message) {
    this.messages = [...this.messages, message].slice(-200);
    this.onChat?.(this.messages);
  }

  toggleMic() {
    const track = this.local?.getAudioTracks()[0];
    if (track) track.enabled = !track.enabled;
    return track?.enabled ?? false;
  }

  toggleCamera() {
    const track = this.local?.getVideoTracks()[0];
    if (track) track.enabled = !track.enabled;
    return track?.enabled ?? false;
  }

  emit() {
    const remote = [...this.peers.entries()].map(([id, p]) => ({ id, name: p.name, stream: p.stream }));
    this.onUpdate?.({ local: this.local, remote });
  }

  leave() {
    this.sendSignal({ kind: 'bye' });
    for (const peer of this.peers.values()) peer.pc?.close();
    this.peers.clear();
    this.local?.getTracks().forEach((t) => t.stop());
    this.channel?.unsubscribe();
    this.local = null;
  }
}
