import { type PlayerColor } from './types';

export interface VoicePeerInfo {
  uid: string;
  displayName: string;
  color: PlayerColor;
  muted: boolean;
}

export type VoiceSignalKind = 'offer' | 'answer' | 'ice' | 'hangup';

export interface VoiceSignalMessage {
  id: string;
  fromUid: string;
  toUid: string;
  kind: VoiceSignalKind;
  payload: string;
}

export type VoicePeerStatus = 'off' | 'muted' | 'live' | 'speaking';

export const MAX_VOICE_SIGNAL_BYTES = 8192;

/**
 * Deterministic mesh initiator rule so two peers never race to send offers
 * simultaneously. Lexicographically smaller UID always creates the offer.
 */
export function shouldInitiateOffer(myUid: string, peerUid: string): boolean {
  if (!myUid || !peerUid || myUid === peerUid) return false;
  return myUid < peerUid;
}

/**
 * Polite peer accepts incoming colliding offers by rolling back local offer.
 */
export function isPolitePeer(myUid: string, peerUid: string): boolean {
  return !shouldInitiateOffer(myUid, peerUid);
}

export function serializeVoicePayload(obj: unknown): string {
  const json = JSON.stringify(obj);
  if (!json || json.length > MAX_VOICE_SIGNAL_BYTES) {
    throw new Error('Voice signaling payload exceeded allowed size.');
  }
  return json;
}

export function parseVoicePayload<T = unknown>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function resolveVoiceStatusForPeer(
  peer: VoicePeerInfo | undefined,
  isSpeaking: boolean,
): VoicePeerStatus {
  if (!peer) return 'off';
  if (peer.muted) return 'muted';
  return isSpeaking ? 'speaking' : 'live';
}
