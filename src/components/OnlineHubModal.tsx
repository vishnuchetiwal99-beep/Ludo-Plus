import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Globe,
  LogOut,
  RefreshCw,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  type FriendEntry,
  type OnlineRoom,
  type OnlineUserProfile,
  type RoomInvite,
} from '../game/onlineTypes';
import { type GameMode, PLAYER_META } from '../game/types';
import {
  addFriendByFriendshipId,
  createOnlineRoom,
  fetchFriends,
  joinOnlineRoom,
  listPublicWaitingRooms,
  removeFriend,
  respondToInvite,
  updateProfileName,
} from '../lib/onlineService';

type HubTab = 'play' | 'friends' | 'invites';

interface OnlineHubModalProps {
  profile: OnlineUserProfile | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  invites: RoomInvite[];
  defaultMode: GameMode;
  onSignIn: () => void;
  onSignOut: () => void;
  onProfileUpdated: (p: OnlineUserProfile) => void;
  onEnterRoom: (room: OnlineRoom) => void;
  onClose: () => void;
}

export function OnlineHubModal({
  profile,
  authReady,
  signingIn,
  authError,
  invites,
  defaultMode,
  onSignIn,
  onSignOut,
  onProfileUpdated,
  onEnterRoom,
  onClose,
}: OnlineHubModalProps) {
  const [tab, setTab] = useState<HubTab>(invites.length > 0 ? 'invites' : 'play');
  const [mode, setMode] = useState<GameMode>(defaultMode);
  const [maxPlayers, setMaxPlayers] = useState<number>(4);
  const [isPublic, setIsPublic] = useState<boolean>(true);
  const [joinCode, setJoinCode] = useState('');
  const [publicRooms, setPublicRooms] = useState<OnlineRoom[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);

  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [friendIdInput, setFriendIdInput] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile?.displayName ?? '');

  const [copiedId, setCopiedId] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setNameDraft(profile?.displayName ?? '');
  }, [profile?.displayName]);

  const loadPublicRooms = async () => {
    if (!profile) return;
    setLoadingRooms(true);
    try {
      const list = await listPublicWaitingRooms();
      setPublicRooms(list);
    } catch {
      setFeedback({ kind: 'err', text: 'Could not load public rooms right now.' });
    } finally {
      setLoadingRooms(false);
    }
  };

  const loadFriends = async () => {
    if (!profile) return;
    try {
      const list = await fetchFriends(profile.uid);
      setFriends(list);
    } catch {
      setFeedback({ kind: 'err', text: 'Could not load your friends list.' });
    }
  };

  useEffect(() => {
    if (!profile) return;
    if (tab === 'play') {
      void loadPublicRooms();
    } else if (tab === 'friends') {
      void loadFriends();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.uid, tab]);

  const handleCopyFriendId = () => {
    if (!profile) return;
    navigator.clipboard?.writeText(profile.friendId).catch(() => {});
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 1800);
  };

  const handleCreateRoom = async () => {
    if (!profile || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const room = await createOnlineRoom(profile, mode, maxPlayers, isPublic);
      onEnterRoom(room);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not create room.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode = async (rawCode: string) => {
    if (!profile || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const room = await joinOnlineRoom(profile, rawCode);
      onEnterRoom(room);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not join room.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddFriend = async () => {
    if (!profile || busy || !friendIdInput.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const added = await addFriendByFriendshipId(profile, friendIdInput);
      setFriendIdInput('');
      setFriends((prev) =>
        prev.some((f) => f.friendUid === added.friendUid) ? prev : [added, ...prev],
      );
      setFeedback({ kind: 'ok', text: `${added.displayName} added to your friends!` });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not add friend.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveFriend = async (friendUid: string) => {
    if (!profile) return;
    try {
      await removeFriend(profile.uid, friendUid);
      setFriends((prev) => prev.filter((f) => f.friendUid !== friendUid));
    } catch {
      setFeedback({ kind: 'err', text: 'Could not remove friend.' });
    }
  };

  const handleSaveName = async () => {
    if (!profile || !nameDraft.trim()) return;
    setBusy(true);
    try {
      const updated = await updateProfileName(profile, nameDraft);
      onProfileUpdated(updated);
      setEditingName(false);
      setFeedback({ kind: 'ok', text: 'Display name updated.' });
    } catch {
      setFeedback({ kind: 'err', text: 'Could not update name.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptInvite = async (invite: RoomInvite) => {
    if (!profile || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const room = await joinOnlineRoom(profile, invite.roomCode);
      await respondToInvite(invite.id, 'accepted');
      onEnterRoom(room);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Room is no longer available.',
      });
      await respondToInvite(invite.id, 'dismissed').catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const handleDismissInvite = async (inviteId: string) => {
    await respondToInvite(inviteId, 'dismissed').catch(() => {});
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="online-hub-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#04142E]/78"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-gradient-to-b from-[#1366BD] to-[#083770] border-[3px] border-[#F8D258] p-5 sm:p-6 shadow-[0_28px_72px_rgba(0,0,0,0.75)] animate-modal-enter">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/18 pb-3">
          <div className="flex items-center gap-2.5">
            <Globe className="w-5 h-5 text-[#FFD74E]" />
            <h2 id="online-hub-title" className="font-display text-2xl font-bold text-white">
              Online & Friends
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close online lobby"
            className="w-9 h-9 rounded-lg bg-[#0A3E7A] hover:bg-[#1052A1] text-white flex items-center justify-center border border-white/20"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sign-In Gate */}
        {!authReady ? (
          <div className="py-12 text-center text-sm text-[#D6E8FF]">
            Connecting to online lobby…
          </div>
        ) : !profile ? (
          <div className="py-8 flex flex-col items-center text-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-[#0A4285] border-2 border-[#FFD74E] flex items-center justify-center">
              <Users className="w-8 h-8 text-[#FFD74E]" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Get Your Friendship ID</h3>
              <p className="mt-1.5 text-sm text-[#CFE4FF] max-w-sm">
                Sign in with Google to receive your unique Friendship ID (like{' '}
                <span className="font-mono text-[#FFD74E]">LP-7K4M9Q</span>), add friends, and play live Ludo Plus matches online.
              </p>
            </div>
            {authError && (
              <p className="text-xs text-[#FFE0E0] bg-[#8E1E1B]/80 px-3 py-2 rounded-lg border border-[#FF9A9C]/50">
                {authError}
              </p>
            )}
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="mt-1 px-6 py-3 rounded-xl bg-[#FFD23F] hover:bg-[#FFDD6B] text-[#0B254A] font-bold text-sm shadow-[0_4px_0_#A67700] transition-all disabled:opacity-70"
            >
              {signingIn ? 'Signing in…' : 'Sign in with Google'}
            </button>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            {/* Compact Player Identity & Friendship ID Strip */}
            <div className="rounded-xl bg-[#072B59]/90 border border-[#F5CE62]/45 p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                {editingName ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      maxLength={24}
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      className="px-2 py-1 rounded bg-white text-[#0B254A] text-xs font-bold w-36"
                      aria-label="Display name"
                    />
                    <button
                      type="button"
                      onClick={handleSaveName}
                      className="px-2.5 py-1 rounded bg-[#FFD23F] text-[#0B254A] text-xs font-bold"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3.5 h-3.5 rounded-full border-2 border-white shrink-0"
                      style={{ backgroundColor: PLAYER_META[profile.avatarColor].primary }}
                    />
                    <span className="font-bold text-sm text-white truncate">
                      {profile.displayName}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingName(true)}
                      className="text-[11px] text-[#9BC4F5] hover:text-white underline"
                    >
                      Edit
                    </button>
                  </div>
                )}
                <div className="mt-1 flex items-center gap-2 text-xs text-[#CFE4FF] tabular-nums">
                  <span>ID:</span>
                  <span
                    className="font-mono font-bold text-[#FFD74E] tracking-wide"
                    data-testid="my-friendship-id"
                  >
                    {profile.friendId}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyFriendId}
                    aria-label="Copy Friendship ID"
                    className="inline-flex items-center gap-1 text-[11px] text-white hover:text-[#FFD74E]"
                  >
                    {copiedId ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                title="Sign out"
                className="p-2 rounded-lg bg-[#0B3D7A] hover:bg-[#1051A0] text-[#CFE4FF] hover:text-white"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#072B59]">
              {(
                [
                  ['play', 'Play Online'],
                  ['friends', `Friends (${friends.length})`],
                  ['invites', `Invites${invites.length > 0 ? ` (${invites.length})` : ''}`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setTab(id);
                    setFeedback(null);
                  }}
                  className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                    tab === id
                      ? 'bg-[#FFD23F] text-[#0B254A]'
                      : 'text-[#C8E0FF] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {feedback && (
              <div
                className={`px-3 py-2 rounded-lg text-xs font-semibold border ${
                  feedback.kind === 'ok'
                    ? 'bg-[#0F6E35]/80 border-[#79F2A6]/50 text-white'
                    : 'bg-[#8E1E1B]/80 border-[#FF9A9C]/50 text-white'
                }`}
              >
                {feedback.text}
              </div>
            )}

            {/* PLAY ONLINE TAB */}
            {tab === 'play' && (
              <div className="flex flex-col gap-4">
                {/* Create Room Card */}
                <div className="rounded-xl bg-[#072B59]/75 border border-white/15 p-3.5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#FFE066]">Create Online Room</span>
                    <div className="flex items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setIsPublic(true)}
                        className={`px-2 py-1 rounded font-semibold ${
                          isPublic ? 'bg-[#1974D4] text-white' : 'text-[#AFCDF2]'
                        }`}
                      >
                        Public
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPublic(false)}
                        className={`px-2 py-1 rounded font-semibold ${
                          !isPublic ? 'bg-[#1974D4] text-white' : 'text-[#AFCDF2]'
                        }`}
                      >
                        Friends Only
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex gap-1">
                      {(['plus', 'classic'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMode(m)}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-bold border ${
                            mode === m
                              ? 'bg-[#1974D4] border-[#FFD23F] text-white'
                              : 'bg-[#0A3466] border-white/15 text-[#C8E0FF]'
                          }`}
                        >
                          {m === 'plus' ? 'Plus' : 'Classic'}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-1">
                      {[2, 3, 4].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setMaxPlayers(n)}
                          className={`flex-1 py-1.5 rounded-lg text-xs font-bold border tabular-nums ${
                            maxPlayers === n
                              ? 'bg-[#1974D4] border-[#FFD23F] text-white'
                              : 'bg-[#0A3466] border-white/15 text-[#C8E0FF]'
                          }`}
                        >
                          {n}P
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCreateRoom}
                    disabled={busy}
                    className="w-full py-2.5 rounded-xl bg-[#FFD23F] hover:bg-[#FFDD6B] text-[#0B254A] font-bold text-sm shadow-[0_3px_0_#A67700] disabled:opacity-60"
                  >
                    {busy ? 'Creating…' : 'Create Room'}
                  </button>
                </div>

                {/* Join with 6-char Room Code */}
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleJoinByCode(joinCode);
                  }}
                >
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="Room Code (e.g. K7M9P2)"
                    maxLength={6}
                    aria-label="Enter room code"
                    className="flex-1 px-3 py-2.5 rounded-xl bg-white text-[#0B254A] placeholder:text-[#5C7394] text-sm font-mono font-bold uppercase"
                  />
                  <button
                    type="submit"
                    disabled={busy || joinCode.trim().length < 6}
                    className="px-5 py-2.5 rounded-xl bg-[#119E43] hover:bg-[#17B34E] text-white font-bold text-sm disabled:opacity-50"
                  >
                    Join
                  </button>
                </form>

                {/* Open Public Rooms */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#CFE4FF]">Open Public Rooms</span>
                    <button
                      type="button"
                      onClick={() => void loadPublicRooms()}
                      className="inline-flex items-center gap-1 text-xs text-[#FFD74E] hover:underline"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                  </div>
                  {publicRooms.length === 0 ? (
                    <div className="py-5 text-center text-xs text-[#B9D6FB] bg-[#072B59]/50 rounded-xl border border-white/10">
                      {loadingRooms ? 'Looking for rooms…' : 'No open rooms yet — create one above!'}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {publicRooms.map((r) => (
                        <div
                          key={r.roomCode}
                          className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#072B59]/80 border border-white/15 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono font-bold text-[#FFD74E]">
                              {r.roomCode}
                            </span>
                            <span className="text-[#CFE4FF] truncate">
                              {r.seats.red?.name ?? 'Host'} · {r.mode === 'plus' ? 'Plus' : 'Classic'} ·{' '}
                              <span className="tabular-nums">
                                {r.playerUids.length}/{r.maxPlayers}
                              </span>
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleJoinByCode(r.roomCode)}
                            disabled={busy}
                            className="px-3 py-1 rounded-lg bg-[#FFD23F] text-[#0B254A] font-bold"
                          >
                            Join
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* FRIENDS TAB */}
            {tab === 'friends' && (
              <div className="flex flex-col gap-4">
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAddFriend();
                  }}
                >
                  <input
                    type="text"
                    value={friendIdInput}
                    onChange={(e) => setFriendIdInput(e.target.value.toUpperCase())}
                    placeholder="Friend ID (e.g. LP-4K9M2X)"
                    maxLength={9}
                    aria-label="Enter friend's Friendship ID"
                    className="flex-1 px-3 py-2.5 rounded-xl bg-white text-[#0B254A] placeholder:text-[#5C7394] text-sm font-mono font-bold uppercase"
                  />
                  <button
                    type="submit"
                    disabled={busy || !friendIdInput.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FFD23F] hover:bg-[#FFDD6B] text-[#0B254A] font-bold text-sm disabled:opacity-50"
                  >
                    <UserPlus className="w-4 h-4" />
                    Add
                  </button>
                </form>

                {friends.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#B9D6FB] bg-[#072B59]/50 rounded-xl border border-white/10">
                    Share your Friendship ID <span className="font-mono font-bold text-[#FFD74E]">{profile.friendId}</span> with friends or enter theirs above!
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {friends.map((f) => (
                      <div
                        key={f.friendUid}
                        className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#072B59]/80 border border-white/15"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-4 h-4 rounded-full border-2 border-white shrink-0"
                            style={{ backgroundColor: PLAYER_META[f.avatarColor].primary }}
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-white truncate">
                              {f.displayName}
                            </div>
                            <div className="text-[11px] font-mono text-[#FFD74E]">
                              {f.friendId}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleRemoveFriend(f.friendUid)}
                          aria-label={`Remove ${f.displayName}`}
                          className="p-2 rounded-lg text-[#B9D6FB] hover:text-[#FF9A9C] hover:bg-white/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* INVITES TAB */}
            {tab === 'invites' && (
              <div className="flex flex-col gap-2">
                {invites.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#B9D6FB] bg-[#072B59]/50 rounded-xl border border-white/10">
                    No pending game invites right now.
                  </div>
                ) : (
                  invites.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#072B59]/85 border border-[#F5CE62]/45"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">
                          {inv.fromName} invited you
                        </div>
                        <div className="text-xs text-[#CFE4FF] tabular-nums">
                          Room <span className="font-mono font-bold text-[#FFD74E]">{inv.roomCode}</span> ·{' '}
                          {inv.mode === 'plus' ? 'Plus' : 'Classic'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleAcceptInvite(inv)}
                          disabled={busy}
                          className="px-3 py-1.5 rounded-lg bg-[#119E43] hover:bg-[#17B34E] text-white text-xs font-bold"
                        >
                          Join
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDismissInvite(inv.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-white/12 text-[#CFE4FF] text-xs font-semibold hover:text-white"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
