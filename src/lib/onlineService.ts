import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { createInitialState } from '../game/ludoEngine';
import {
  FRIEND_ID_REGEX,
  type FriendEntry,
  generateFriendId,
  generateRandomCode,
  normalizeFriendId,
  normalizeRoomCode,
  type OnlineReaction,
  type OnlineRoom,
  type OnlineSeatInfo,
  type OnlineUserProfile,
  ROOM_CODE_REGEX,
  type RoomInvite,
  type RoomMessage,
  sanitizeChatMessage,
  sanitizeDisplayName,
} from '../game/onlineTypes';
import {
  type GameMode,
  type GameState,
  type MatchConfig,
  type PlayerColor,
  TURN_ORDER,
} from '../game/types';
import {
  auth,
  db,
  googleWebClientId,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';

declare global {
  interface Window {
    LudoPlusNative?: {
      postMessage(message: string): void;
      onmessage: ((event: MessageEvent<unknown>) => void) | null;
    };
  }
}

/** Strip any `undefined` keys recursively so Firestore accepts the GameState map cleanly. */
function serializeGameState(state: GameState): Record<string, unknown> {
  return JSON.parse(
    JSON.stringify({
      ...state,
      lastEvent: state.lastEvent
        ? {
            type: state.lastEvent.type,
            color: state.lastEvent.color,
            tokenId: state.lastEvent.tokenId ?? null,
            captured: state.lastEvent.captured ?? null,
            bonusTurn: state.lastEvent.bonusTurn,
            powerTile: state.lastEvent.powerTile ?? null,
            hopPath: state.lastEvent.hopPath,
            message: state.lastEvent.message,
          }
        : null,
    }),
  ) as Record<string, unknown>;
}

export async function signInWithGoogle(): Promise<User> {
  const nativeBridge = window.LudoPlusNative;
  if (nativeBridge) {
    const requestId = crypto.randomUUID();
    const idToken = await new Promise<string>((resolve, reject) => {
      const cleanup = () => {
        if (nativeBridge.onmessage === handleMessage) {
          nativeBridge.onmessage = null;
        }
        window.clearTimeout(timeout);
      };
      const handleMessage = (event: MessageEvent<unknown>) => {
        if (typeof event.data !== 'string') return;

        let response: { type?: string; requestId?: string; idToken?: string; error?: string };
        try {
          response = JSON.parse(event.data);
        } catch {
          return;
        }
        if (response.type !== 'googleSignInResult' || response.requestId !== requestId) return;

        cleanup();
        if (response.idToken) {
          resolve(response.idToken);
        } else {
          reject(new Error(response.error || 'Google sign-in failed.'));
        }
      };
      const timeout = window.setTimeout(() => {
        cleanup();
        reject(new Error('Google sign-in timed out. Please try again.'));
      }, 180_000);

      nativeBridge.onmessage = handleMessage;
      try {
        nativeBridge.postMessage(
          JSON.stringify({
            type: 'googleSignIn',
            requestId,
            serverClientId: googleWebClientId,
          }),
        );
      } catch (error) {
        cleanup();
        reject(error instanceof Error ? error : new Error('Could not start Google sign-in.'));
      }
    });

    const credential = GoogleAuthProvider.credential(idToken);
    return (await signInWithCredential(auth, credential)).user;
  }

  const res = await signInWithPopup(auth, googleProvider);
  return res.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfile(user: User): Promise<OnlineUserProfile> {
  const profileRef = doc(db, 'users', user.uid);
  try {
    const existing = await getDoc(profileRef);
    if (existing.exists()) {
      const data = existing.data();
      return {
        uid: user.uid,
        displayName: String(data.displayName || 'Player'),
        friendId: String(data.friendId),
        avatarColor: (data.avatarColor as PlayerColor) || 'red',
        wins: Number(data.wins) || 0,
        matchesPlayed: Number(data.matchesPlayed) || 0,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
  }

  const displayName = sanitizeDisplayName(
    user.displayName || user.email?.split('@')[0],
    'Player',
  );
  const avatarColor: PlayerColor =
    TURN_ORDER[Math.floor(Math.random() * TURN_ORDER.length)];

  // Attempt up to 5 random Friendship IDs to guarantee uniqueness
  for (let attempt = 0; attempt < 5; attempt++) {
    const friendId = generateFriendId();
    const idRef = doc(db, 'friendIds', friendId);
    const snap = await getDoc(idRef);
    if (snap.exists()) continue;

    const batch = writeBatch(db);
    batch.set(profileRef, {
      uid: user.uid,
      displayName,
      friendId,
      avatarColor,
      wins: 0,
      matchesPlayed: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(idRef, {
      friendId,
      uid: user.uid,
      displayName,
      avatarColor,
      createdAt: serverTimestamp(),
    });
    try {
      await batch.commit();
      return {
        uid: user.uid,
        displayName,
        friendId,
        avatarColor,
        wins: 0,
        matchesPlayed: 0,
      };
    } catch (error) {
      if (attempt === 4) {
        handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
      }
    }
  }
  throw new Error('Could not generate a unique Friendship ID. Please try again.');
}

export async function updateProfileName(
  profile: OnlineUserProfile,
  rawName: string,
): Promise<OnlineUserProfile> {
  const displayName = sanitizeDisplayName(rawName, profile.displayName);
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', profile.uid), {
    displayName,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'friendIds', profile.friendId), {
    displayName,
  });
  try {
    await batch.commit();
    return { ...profile, displayName };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${profile.uid}`);
  }
}

export async function fetchFriends(uid: string): Promise<FriendEntry[]> {
  const path = `users/${uid}/friends`;
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        friendUid: String(data.friendUid),
        friendId: String(data.friendId),
        displayName: String(data.displayName),
        avatarColor: (data.avatarColor as PlayerColor) || 'blue',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addFriendByFriendshipId(
  myProfile: OnlineUserProfile,
  rawId: string,
): Promise<FriendEntry> {
  const friendId = normalizeFriendId(rawId);
  if (!FRIEND_ID_REGEX.test(friendId)) {
    throw new Error('Enter a valid Friendship ID (e.g. LP-4K9M2X).');
  }
  if (friendId === myProfile.friendId) {
    throw new Error('You cannot add your own Friendship ID.');
  }

  let targetData: { uid: string; friendId: string; displayName: string; avatarColor: PlayerColor };
  try {
    const snap = await getDoc(doc(db, 'friendIds', friendId));
    if (!snap.exists()) {
      throw new Error(`No player found with ID ${friendId}.`);
    }
    const d = snap.data();
    targetData = {
      uid: String(d.uid),
      friendId: String(d.friendId),
      displayName: String(d.displayName),
      avatarColor: (d.avatarColor as PlayerColor) || 'blue',
    };
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('No player found')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, `friendIds/${friendId}`);
  }

  const entryPath = `users/${myProfile.uid}/friends/${targetData.uid}`;
  try {
    await setDoc(doc(db, 'users', myProfile.uid, 'friends', targetData.uid), {
      friendUid: targetData.uid,
      friendId: targetData.friendId,
      displayName: sanitizeDisplayName(targetData.displayName, 'Friend'),
      avatarColor: targetData.avatarColor,
      addedAt: serverTimestamp(),
    });
    return {
      friendUid: targetData.uid,
      friendId: targetData.friendId,
      displayName: targetData.displayName,
      avatarColor: targetData.avatarColor,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, entryPath);
  }
}

export async function removeFriend(uid: string, friendUid: string): Promise<void> {
  const path = `users/${uid}/friends/${friendUid}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'friends', friendUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function pickNextSeatColor(
  seats: Partial<Record<PlayerColor, OnlineSeatInfo>>,
  maxPlayers: number,
): PlayerColor | null {
  const preferredOrder: PlayerColor[] =
    maxPlayers === 2 ? ['red', 'yellow'] : ['red', 'green', 'yellow', 'blue'];
  for (const c of preferredOrder) {
    if (!seats[c]) return c;
  }
  for (const c of TURN_ORDER) {
    if (!seats[c]) return c;
  }
  return null;
}

export async function createOnlineRoom(
  profile: OnlineUserProfile,
  mode: GameMode,
  maxPlayers: number,
  isPublic: boolean,
): Promise<OnlineRoom> {
  const clampedMax = Math.max(2, Math.min(4, maxPlayers));
  const roomCode = generateRandomCode(6);
  const hostSeat: OnlineSeatInfo = {
    uid: profile.uid,
    name: sanitizeDisplayName(profile.displayName, 'Host'),
    friendId: profile.friendId,
    avatarColor: profile.avatarColor,
  };
  const roomData = {
    roomCode,
    hostUid: profile.uid,
    mode,
    maxPlayers: clampedMax,
    status: 'waiting' as const,
    isPublic,
    playerUids: [profile.uid],
    seats: { red: hostSeat },
    updatedByUid: profile.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'rooms', roomCode), roomData);
    return {
      roomCode,
      hostUid: profile.uid,
      mode,
      maxPlayers: clampedMax,
      status: 'waiting',
      isPublic,
      playerUids: [profile.uid],
      seats: { red: hostSeat },
      updatedByUid: profile.uid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomCode}`);
  }
}

export async function joinOnlineRoom(
  profile: OnlineUserProfile,
  rawCode: string,
): Promise<OnlineRoom> {
  const roomCode = normalizeRoomCode(rawCode);
  if (!ROOM_CODE_REGEX.test(roomCode)) {
    throw new Error('Enter a valid 6-character room code.');
  }

  const ref = doc(db, 'rooms', roomCode);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error(`Room ${roomCode} was not found.`);
      }
      const data = snap.data() as OnlineRoom;
      // Already inside the room (reconnect)
      if (data.playerUids.includes(profile.uid)) {
        return data;
      }
      if (data.status !== 'waiting') {
        throw new Error('This match has already started.');
      }
      if (data.playerUids.length >= data.maxPlayers) {
        throw new Error('This room is already full.');
      }
      const seatColor = pickNextSeatColor(data.seats || {}, data.maxPlayers);
      if (!seatColor) {
        throw new Error('No open seats remain in this room.');
      }
      const nextSeats: Partial<Record<PlayerColor, OnlineSeatInfo>> = {
        ...data.seats,
        [seatColor]: {
          uid: profile.uid,
          name: sanitizeDisplayName(profile.displayName, 'Player'),
          friendId: profile.friendId,
          avatarColor: profile.avatarColor,
        },
      };
      const nextUids = [...data.playerUids, profile.uid];
      tx.update(ref, {
        playerUids: nextUids,
        seats: nextSeats,
        updatedByUid: profile.uid,
        updatedAt: serverTimestamp(),
      });
      return {
        ...data,
        playerUids: nextUids,
        seats: nextSeats,
        updatedByUid: profile.uid,
      };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('not found') ||
        error.message.includes('already started') ||
        error.message.includes('already full') ||
        error.message.includes('No open seats'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomCode}`);
  }
}

export async function leaveOnlineRoom(room: OnlineRoom, uid: string): Promise<void> {
  const ref = doc(db, 'rooms', room.roomCode);
  if (room.hostUid === uid && room.status === 'waiting') {
    try {
      await deleteDoc(ref);
      return;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `rooms/${room.roomCode}`);
    }
  }
  if (room.status !== 'waiting') return;
  const nextUids = room.playerUids.filter((id) => id !== uid);
  const nextSeats: Partial<Record<PlayerColor, OnlineSeatInfo>> = { ...room.seats };
  for (const color of TURN_ORDER) {
    if (nextSeats[color]?.uid === uid) {
      delete nextSeats[color];
    }
  }
  try {
    await updateDoc(ref, {
      playerUids: nextUids,
      seats: nextSeats,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${room.roomCode}`);
  }
}

export async function startOnlineRoom(room: OnlineRoom, hostUid: string): Promise<void> {
  if (room.playerUids.length < 2) {
    throw new Error('Wait for at least 2 players to join before starting.');
  }
  const matchConfig: MatchConfig = {
    mode: room.mode,
    seats: {
      red: room.seats.red ? 'human' : 'off',
      green: room.seats.green ? 'human' : 'off',
      yellow: room.seats.yellow ? 'human' : 'off',
      blue: room.seats.blue ? 'human' : 'off',
    },
    names: {
      red: room.seats.red?.name ?? 'Red',
      green: room.seats.green?.name ?? 'Green',
      yellow: room.seats.yellow?.name ?? 'Yellow',
      blue: room.seats.blue?.name ?? 'Blue',
    },
  };
  const initialState = createInitialState(matchConfig);
  try {
    await updateDoc(doc(db, 'rooms', room.roomCode), {
      status: 'playing',
      gameState: serializeGameState(initialState),
      updatedByUid: hostUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${room.roomCode}`);
  }
}

export async function pushOnlineMove(
  roomCode: string,
  nextState: GameState,
  uid: string,
): Promise<void> {
  const status = nextState.winner !== null ? 'finished' : 'playing';
  try {
    await updateDoc(doc(db, 'rooms', roomCode), {
      status,
      gameState: serializeGameState(nextState),
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomCode}`);
  }
}

export async function pushOnlineReaction(
  roomCode: string,
  reaction: OnlineReaction,
  uid: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomCode), {
      lastReaction: reaction,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomCode}`);
  }
}

export async function listPublicWaitingRooms(): Promise<OnlineRoom[]> {
  try {
    const q = query(
      collection(db, 'rooms'),
      where('status', '==', 'waiting'),
      where('isPublic', '==', true),
      limit(15),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as OnlineRoom);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'rooms');
  }
}

export async function sendRoomInvite(
  myProfile: OnlineUserProfile,
  friend: FriendEntry,
  room: OnlineRoom,
): Promise<void> {
  const inviteId = `inv_${Date.now()}_${generateRandomCode(4)}`;
  try {
    await setDoc(doc(db, 'invites', inviteId), {
      fromUid: myProfile.uid,
      fromName: sanitizeDisplayName(myProfile.displayName, 'Player'),
      fromFriendId: myProfile.friendId,
      toUid: friend.friendUid,
      roomCode: room.roomCode,
      mode: room.mode,
      status: 'pending',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `invites/${inviteId}`);
  }
}

export async function respondToInvite(
  inviteId: string,
  status: 'accepted' | 'dismissed',
): Promise<void> {
  try {
    await updateDoc(doc(db, 'invites', inviteId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `invites/${inviteId}`);
  }
}

export function subscribeToRoom(
  roomCode: string,
  onUpdate: (room: OnlineRoom | null) => void,
  onError: (err: unknown) => void,
): () => void {
  const path = `rooms/${roomCode}`;
  return onSnapshot(
    doc(db, 'rooms', roomCode),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(snap.data() as OnlineRoom);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    },
  );
}

export function subscribeToPendingInvites(
  uid: string,
  onUpdate: (invites: RoomInvite[]) => void,
): () => void {
  const path = 'invites';
  const q = query(
    collection(db, path),
    where('toUid', '==', uid),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      const pending: RoomInvite[] = [];
      for (const d of snap.docs) {
        const data = d.data();
        if (data.status === 'pending') {
          pending.push({
            id: d.id,
            fromUid: String(data.fromUid),
            fromName: String(data.fromName),
            fromFriendId: String(data.fromFriendId),
            toUid: String(data.toUid),
            roomCode: String(data.roomCode),
            mode: data.mode === 'classic' ? 'classic' : 'plus',
            status: 'pending',
          });
        }
      }
      onUpdate(pending);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // non-fatal background invite feed
      }
    },
  );
}

export async function recordOnlineOutcome(
  profile: OnlineUserProfile,
  didWin: boolean,
): Promise<OnlineUserProfile> {
  const nextMatches = profile.matchesPlayed + 1;
  const nextWins = profile.wins + (didWin ? 1 : 0);
  try {
    await updateDoc(doc(db, 'users', profile.uid), {
      matchesPlayed: nextMatches,
      wins: nextWins,
      updatedAt: serverTimestamp(),
    });
    return { ...profile, matchesPlayed: nextMatches, wins: nextWins };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${profile.uid}`);
  }
}

export function findColorForUid(room: OnlineRoom, uid: string): PlayerColor | null {
  for (const color of TURN_ORDER) {
    if (room.seats[color]?.uid === uid) {
      return color;
    }
  }
  return null;
}

export async function sendRoomMessage(
  roomCode: string,
  profile: OnlineUserProfile,
  senderColor: PlayerColor,
  rawText: string,
): Promise<void> {
  const text = sanitizeChatMessage(rawText);
  if (!text) return;
  const msgId = `msg_${Date.now()}_${generateRandomCode(4)}`;
  const path = `rooms/${roomCode}/messages/${msgId}`;
  try {
    await setDoc(doc(db, 'rooms', roomCode, 'messages', msgId), {
      senderUid: profile.uid,
      senderName: sanitizeDisplayName(profile.displayName, 'Player'),
      senderColor,
      text,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeToRoomMessages(
  roomCode: string,
  onUpdate: (messages: RoomMessage[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const path = `rooms/${roomCode}/messages`;
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'asc'),
    limitToLast(60),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: RoomMessage[] = snap.docs.map((d) => {
        const data = d.data();
        const ts = data.createdAt;
        const createdAtMs =
          ts instanceof Timestamp ? ts.toMillis() : Date.now();
        const rawColor = data.senderColor;
        const senderColor: PlayerColor =
          rawColor === 'green' || rawColor === 'yellow' || rawColor === 'blue'
            ? rawColor
            : 'red';
        return {
          id: d.id,
          senderUid: String(data.senderUid ?? ''),
          senderName: String(data.senderName ?? 'Player'),
          senderColor,
          text: String(data.text ?? ''),
          createdAtMs,
        };
      });
      onUpdate(list);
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

