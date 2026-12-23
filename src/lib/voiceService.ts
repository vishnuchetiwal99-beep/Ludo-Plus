import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  generateRandomCode,
  type OnlineUserProfile,
  sanitizeDisplayName,
} from '../game/onlineTypes';
import { type PlayerColor } from '../game/types';
import {
  isPolitePeer,
  parseVoicePayload,
  serializeVoicePayload,
  shouldInitiateOffer,
  type VoicePeerInfo,
  type VoiceSignalKind,
  type VoiceSignalMessage,
} from '../game/voiceUtils';
import { db, handleFirestoreError, OperationType } from './firebase';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export function subscribeToVoicePeers(
  roomCode: string,
  onUpdate: (peers: VoicePeerInfo[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const path = `rooms/${roomCode}/voicePeers`;
  const q = query(collection(db, path), limit(8));
  return onSnapshot(
    q,
    (snap) => {
      const peers: VoicePeerInfo[] = snap.docs.map((d) => {
        const data = d.data();
        const c = data.color;
        const color: PlayerColor =
          c === 'green' || c === 'yellow' || c === 'blue' ? c : 'red';
        return {
          uid: String(data.uid ?? d.id),
          displayName: String(data.displayName ?? 'Player'),
          color,
          muted: Boolean(data.muted),
        };
      });
      onUpdate(peers);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    },
  );
}

async function joinVoicePeerDoc(
  roomCode: string,
  profile: OnlineUserProfile,
  color: PlayerColor,
  muted: boolean,
): Promise<void> {
  const path = `rooms/${roomCode}/voicePeers/${profile.uid}`;
  try {
    await setDoc(doc(db, 'rooms', roomCode, 'voicePeers', profile.uid), {
      uid: profile.uid,
      displayName: sanitizeDisplayName(profile.displayName, 'Player'),
      color,
      muted,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function updateVoicePeerMutedDoc(
  roomCode: string,
  uid: string,
  muted: boolean,
): Promise<void> {
  const path = `rooms/${roomCode}/voicePeers/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'voicePeers', uid), {
      muted,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveVoicePeerDoc(roomCode: string, uid: string): Promise<void> {
  const path = `rooms/${roomCode}/voicePeers/${uid}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomCode, 'voicePeers', uid));
  } catch {
    // Best-effort cleanup on leave / unload
  }
}

async function sendVoiceSignal(
  roomCode: string,
  fromUid: string,
  toUid: string,
  kind: VoiceSignalKind,
  payloadObj: unknown,
): Promise<void> {
  const signalId = `sig_${Date.now()}_${generateRandomCode(5)}`;
  const path = `rooms/${roomCode}/voiceSignals/${signalId}`;
  try {
    await setDoc(doc(db, 'rooms', roomCode, 'voiceSignals', signalId), {
      fromUid,
      toUid,
      kind,
      payload: serializeVoicePayload(payloadObj),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

interface PeerSession {
  pc: RTCPeerConnection;
  makingOffer: boolean;
  ignoreOffer: boolean;
  pendingIce: RTCIceCandidateInit[];
  remoteAudioEl: HTMLAudioElement | null;
  remoteStream: MediaStream | null;
}

interface StreamMeter {
  source: MediaStreamAudioSourceNode;
  analyser: AnalyserNode;
  data: Uint8Array<ArrayBuffer>;
}

export class RoomVoiceController {
  private readonly roomCode: string;
  private readonly profile: OnlineUserProfile;
  private readonly myColor: PlayerColor;
  private readonly onSpeakingChange: (speakingUids: Set<string>) => void;
  private readonly onError: (msg: string) => void;

  private localStream: MediaStream | null = null;
  private micMuted = false;
  private speakerMuted = false;
  private destroyed = false;

  private peers = new Map<string, PeerSession>();
  private unsubSignals: (() => void) | null = null;
  private processedSignalIds = new Set<string>();
  private signalQueue: Promise<void> = Promise.resolve();

  private audioCtx: AudioContext | null = null;
  private meters = new Map<string, StreamMeter>();
  private meterTimerId: number | null = null;

  constructor(opts: {
    roomCode: string;
    profile: OnlineUserProfile;
    myColor: PlayerColor;
    onSpeakingChange: (speakingUids: Set<string>) => void;
    onError: (msg: string) => void;
  }) {
    this.roomCode = opts.roomCode;
    this.profile = opts.profile;
    this.myColor = opts.myColor;
    this.onSpeakingChange = opts.onSpeakingChange;
    this.onError = opts.onError;
  }

  async start(): Promise<void> {
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone voice call is not supported in this browser.');
    }
    if (typeof RTCPeerConnection === 'undefined') {
      throw new Error('WebRTC voice call is unavailable on this device.');
    }

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone permission denied. Allow mic access in your browser to talk.'
          : err instanceof DOMException && err.name === 'NotFoundError'
            ? 'No microphone was found on this device.'
            : 'Could not start microphone for voice call.';
      throw new Error(msg);
    }

    if (this.destroyed) {
      this.stopLocalMedia();
      return;
    }

    this.attachAudioMeter(this.profile.uid, this.localStream);
    this.startMeterLoop();
    this.subscribeSignals();
    await joinVoicePeerDoc(this.roomCode, this.profile, this.myColor, this.micMuted);
  }

  setMicMuted(muted: boolean): void {
    this.micMuted = muted;
    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = !muted;
      }
    }
    void updateVoicePeerMutedDoc(this.roomCode, this.profile.uid, muted).catch(() => {});
  }

  setSpeakerMuted(muted: boolean): void {
    this.speakerMuted = muted;
    for (const session of this.peers.values()) {
      if (session.remoteAudioEl) {
        session.remoteAudioEl.muted = muted;
      }
    }
  }

  syncPeers(activePeers: VoicePeerInfo[]): void {
    if (this.destroyed || !this.localStream) return;
    const activeSet = new Set(
      activePeers.map((p) => p.uid).filter((uid) => uid !== this.profile.uid),
    );

    // Tear down peers that left voice
    for (const existingUid of Array.from(this.peers.keys())) {
      if (!activeSet.has(existingUid)) {
        this.closePeer(existingUid);
      }
    }

    // Create connections for newly joined peers
    for (const peerUid of activeSet) {
      if (!this.peers.has(peerUid)) {
        const session = this.createPeerSession(peerUid);
        if (shouldInitiateOffer(this.profile.uid, peerUid)) {
          void this.initiateOffer(peerUid, session);
        }
      }
    }
  }

  private subscribeSignals(): void {
    const path = `rooms/${this.roomCode}/voiceSignals`;
    const q = query(
      collection(db, path),
      where('toUid', '==', this.profile.uid),
      limit(50),
    );
    this.unsubSignals = onSnapshot(
      q,
      (snap) => {
        for (const change of snap.docChanges()) {
          if (change.type !== 'added') continue;
          const id = change.doc.id;
          if (this.processedSignalIds.has(id)) continue;
          this.processedSignalIds.add(id);

          const data = change.doc.data();
          const msg: VoiceSignalMessage = {
            id,
            fromUid: String(data.fromUid ?? ''),
            toUid: String(data.toUid ?? ''),
            kind: data.kind as VoiceSignalKind,
            payload: String(data.payload ?? ''),
          };

          this.signalQueue = this.signalQueue
            .then(() => this.handleIncomingSignal(msg))
            .catch(() => {})
            .finally(() => {
              void deleteDoc(doc(db, 'rooms', this.roomCode, 'voiceSignals', id)).catch(
                () => {},
              );
            });
        }
      },
      () => {
        this.onError('Voice signaling connection interrupted.');
      },
    );
  }

  private createPeerSession(peerUid: string): PeerSession {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    const session: PeerSession = {
      pc,
      makingOffer: false,
      ignoreOffer: false,
      pendingIce: [],
      remoteAudioEl: null,
      remoteStream: null,
    };
    this.peers.set(peerUid, session);

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (event) => {
      if (event.candidate && !this.destroyed) {
        void sendVoiceSignal(
          this.roomCode,
          this.profile.uid,
          peerUid,
          'ice',
          event.candidate.toJSON(),
        ).catch(() => {});
      }
    };

    pc.ontrack = (event) => {
      const stream = event.streams[0] ?? new MediaStream([event.track]);
      session.remoteStream = stream;
      if (!session.remoteAudioEl) {
        const audio = document.createElement('audio');
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        audio.muted = this.speakerMuted;
        audio.style.display = 'none';
        document.body.appendChild(audio);
        session.remoteAudioEl = audio;
      }
      session.remoteAudioEl.srcObject = stream;
      void session.remoteAudioEl.play().catch(() => {});
      this.attachAudioMeter(peerUid, stream);
    };

    pc.onconnectionstatechange = () => {
      if (
        pc.connectionState === 'failed' &&
        !this.destroyed &&
        shouldInitiateOffer(this.profile.uid, peerUid)
      ) {
        void this.initiateOffer(peerUid, session, true);
      }
    };

    return session;
  }

  private async initiateOffer(
    peerUid: string,
    session: PeerSession,
    iceRestart = false,
  ): Promise<void> {
    if (this.destroyed || session.makingOffer) return;
    try {
      session.makingOffer = true;
      const offer = await session.pc.createOffer({ iceRestart });
      if (session.pc.signalingState !== 'stable') return;
      await session.pc.setLocalDescription(offer);
      if (session.pc.localDescription) {
        await sendVoiceSignal(
          this.roomCode,
          this.profile.uid,
          peerUid,
          'offer',
          session.pc.localDescription.toJSON(),
        );
      }
    } catch {
      // Peer may have disconnected mid-offer
    } finally {
      session.makingOffer = false;
    }
  }

  private async handleIncomingSignal(msg: VoiceSignalMessage): Promise<void> {
    if (this.destroyed || !msg.fromUid || msg.fromUid === this.profile.uid) return;

    if (msg.kind === 'hangup') {
      this.closePeer(msg.fromUid);
      return;
    }

    let session = this.peers.get(msg.fromUid);
    if (!session) {
      session = this.createPeerSession(msg.fromUid);
    }
    const { pc } = session;

    if (msg.kind === 'offer' || msg.kind === 'answer') {
      const desc = parseVoicePayload<RTCSessionDescriptionInit>(msg.payload);
      if (!desc) return;

      const polite = isPolitePeer(this.profile.uid, msg.fromUid);
      const offerCollision =
        msg.kind === 'offer' &&
        (session.makingOffer || pc.signalingState !== 'stable');
      session.ignoreOffer = !polite && offerCollision;
      if (session.ignoreOffer) return;

      try {
        await pc.setRemoteDescription(desc);
        await this.flushPendingIce(session);
        if (msg.kind === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (pc.localDescription) {
            await sendVoiceSignal(
              this.roomCode,
              this.profile.uid,
              msg.fromUid,
              'answer',
              pc.localDescription.toJSON(),
            );
          }
        }
      } catch {
        // Ignore stale signaling frame
      }
      return;
    }

    if (msg.kind === 'ice') {
      const candidate = parseVoicePayload<RTCIceCandidateInit>(msg.payload);
      if (!candidate) return;
      if (pc.remoteDescription) {
        try {
          await pc.addIceCandidate(candidate);
        } catch {
          // Ignore invalid/late candidate
        }
      } else {
        session.pendingIce.push(candidate);
      }
    }
  }

  private async flushPendingIce(session: PeerSession): Promise<void> {
    if (!session.pendingIce.length) return;
    const queued = session.pendingIce.splice(0, session.pendingIce.length);
    for (const c of queued) {
      try {
        await session.pc.addIceCandidate(c);
      } catch {
        // Ignore stale candidate
      }
    }
  }

  private ensureAudioContext(): AudioContext | null {
    if (this.audioCtx) return this.audioCtx;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return null;
    try {
      this.audioCtx = new Ctx();
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
    } catch {
      return null;
    }
    return this.audioCtx;
  }

  private attachAudioMeter(uid: string, stream: MediaStream): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    this.detachAudioMeter(uid);
    try {
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const buffer = new ArrayBuffer(analyser.frequencyBinCount);
      const data = new Uint8Array(buffer);
      this.meters.set(uid, { source, analyser, data });
    } catch {
      // Metering is progressive enhancement
    }
  }

  private detachAudioMeter(uid: string): void {
    const meter = this.meters.get(uid);
    if (meter) {
      try {
        meter.source.disconnect();
      } catch {
        // ignore
      }
      this.meters.delete(uid);
    }
  }

  private startMeterLoop(): void {
    if (this.meterTimerId !== null) return;
    this.meterTimerId = window.setInterval(() => {
      if (this.destroyed) return;
      const active = new Set<string>();
      for (const [uid, meter] of this.meters.entries()) {
        if (uid === this.profile.uid && this.micMuted) continue;
        meter.analyser.getByteTimeDomainData(meter.data);
        let maxDev = 0;
        for (let i = 0; i < meter.data.length; i++) {
          const dev = Math.abs(meter.data[i] - 128);
          if (dev > maxDev) maxDev = dev;
        }
        if (maxDev >= 7) {
          active.add(uid);
        }
      }
      this.onSpeakingChange(active);
    }, 150);
  }

  private closePeer(peerUid: string): void {
    const session = this.peers.get(peerUid);
    if (!session) return;
    this.detachAudioMeter(peerUid);
    try {
      session.pc.close();
    } catch {
      // ignore
    }
    if (session.remoteAudioEl) {
      session.remoteAudioEl.srcObject = null;
      session.remoteAudioEl.remove();
    }
    this.peers.delete(peerUid);
  }

  private stopLocalMedia(): void {
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
      this.localStream = null;
    }
  }

  async destroy(): Promise<void> {
    if (this.destroyed) return;
    this.destroyed = true;

    if (this.meterTimerId !== null) {
      window.clearInterval(this.meterTimerId);
      this.meterTimerId = null;
    }
    this.onSpeakingChange(new Set());

    if (this.unsubSignals) {
      this.unsubSignals();
      this.unsubSignals = null;
    }

    for (const peerUid of Array.from(this.peers.keys())) {
      void sendVoiceSignal(
        this.roomCode,
        this.profile.uid,
        peerUid,
        'hangup',
        { bye: true },
      ).catch(() => {});
      this.closePeer(peerUid);
    }

    this.detachAudioMeter(this.profile.uid);
    this.stopLocalMedia();

    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }

    await leaveVoicePeerDoc(this.roomCode, this.profile.uid);
  }
}
