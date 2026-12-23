import { GameMode, GameState, PlayerColor } from './types';

export interface OnlineUserProfile {
  uid: string;
  displayName: string;
  friendId: string; // LP-XXXXXX
  avatarColor: PlayerColor;
  wins: number;
  matchesPlayed: number;
}

export interface FriendEntry {
  friendUid: string;
  friendId: string;
  displayName: string;
  avatarColor: PlayerColor;
}

export interface RoomInvite {
  id: string;
  fromUid: string;
  fromName: string;
  fromFriendId: string;
  toUid: string;
  roomCode: string;
  mode: GameMode;
  status: 'pending' | 'accepted' | 'dismissed';
}

export interface OnlineSeatInfo {
  uid: string;
  name: string;
  friendId: string;
  avatarColor: PlayerColor;
}

export interface OnlineReaction {
  color: PlayerColor;
  text: string;
  seq: number;
}

export interface OnlineRoom {
  roomCode: string;
  hostUid: string;
  mode: GameMode;
  maxPlayers: number;
  status: 'waiting' | 'playing' | 'finished';
  isPublic: boolean;
  playerUids: string[];
  seats: Partial<Record<PlayerColor, OnlineSeatInfo>>;
  gameState?: GameState;
  lastReaction?: OnlineReaction;
  updatedByUid: string;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const FRIEND_ID_REGEX = /^LP-[A-Z0-9]{6}$/;
export const ROOM_CODE_REGEX = /^[A-Z0-9]{6}$/;

export function generateRandomCode(length = 6): string {
  const arr = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < length; i++) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[arr[i] % CODE_ALPHABET.length];
  }
  return out;
}

export function generateFriendId(): string {
  return `LP-${generateRandomCode(6)}`;
}

export function normalizeFriendId(input: string): string {
  const cleaned = input.trim().toUpperCase().replace(/\s+/g, '');
  if (cleaned.startsWith('LP-')) return cleaned;
  if (/^LP[A-Z0-9]{6}$/.test(cleaned)) return `LP-${cleaned.slice(2)}`;
  if (/^[A-Z0-9]{6}$/.test(cleaned)) return `LP-${cleaned}`;
  return cleaned;
}

export function normalizeRoomCode(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function sanitizeDisplayName(name: string | null | undefined, fallback = 'Player'): string {
  const trimmed = (name ?? '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return fallback;
  return trimmed.slice(0, 24);
}

export const MAX_CHAT_MESSAGE_LENGTH = 160;

export interface RoomMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderColor: PlayerColor;
  text: string;
  createdAtMs: number;
}

export function sanitizeChatMessage(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, MAX_CHAT_MESSAGE_LENGTH);
}

export function formatBubblePreview(text: string, maxLen = 28): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

