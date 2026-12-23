import { useEffect, useState } from 'react';
import { Check, Copy, MessageCircle, Mic, MicOff, Phone, PhoneOff, Send } from 'lucide-react';
import {
  type FriendEntry,
  type OnlineRoom,
  type OnlineUserProfile,
} from '../game/onlineTypes';
import { PLAYER_META, TURN_ORDER } from '../game/types';
import { type VoicePeerInfo } from '../game/voiceUtils';
import { fetchFriends, sendRoomInvite } from '../lib/onlineService';

interface OnlineWaitingRoomProps {
  room: OnlineRoom;
  profile: OnlineUserProfile;
  unreadChatCount?: number;
  voicePeers: VoicePeerInfo[];
  voiceJoined: boolean;
  voiceJoining: boolean;
  micMuted: boolean;
  voiceError: string | null;
  onToggleVoice: () => void;
  onToggleMicMute: () => void;
  onOpenChat: () => void;
  onStartMatch: () => void;
  onLeave: () => void;
}

export function OnlineWaitingRoom({
  room,
  profile,
  unreadChatCount = 0,
  voicePeers,
  voiceJoined,
  voiceJoining,
  micMuted,
  voiceError,
  onToggleVoice,
  onToggleMicMute,
  onOpenChat,
  onStartMatch,
  onLeave,
}: OnlineWaitingRoomProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [invitedUids, setInvitedUids] = useState<Set<string>>(new Set());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isHost = room.hostUid === profile.uid;
  const canStart = isHost && room.playerUids.length >= 2;

  useEffect(() => {
    void fetchFriends(profile.uid)
      .then(setFriends)
      .catch(() => {});
  }, [profile.uid]);

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(room.roomCode).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleInviteFriend = async (friend: FriendEntry) => {
    setErrorMsg(null);
    try {
      await sendRoomInvite(profile, friend, room);
      setInvitedUids((prev) => new Set(prev).add(friend.friendUid));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send invite.');
    }
  };

  return (
    <main className="flex-1 w-full max-w-md mx-auto px-4 py-8 flex items-center justify-center">
      <div className="w-full rounded-2xl bg-gradient-to-b from-[#1366BD] to-[#083770] border-[3px] border-[#F8D258] p-6 shadow-[0_24px_64px_rgba(0,0,0,0.65)] flex flex-col gap-5">
        <div className="text-center">
          <h2 className="font-display text-3xl font-bold text-white">Room Lobby</h2>
          <p className="mt-1 text-xs text-[#CFE4FF]">
            {room.mode === 'plus' ? 'Ludo Plus (Power Tiles)' : 'Classic Ludo'} ·{' '}
            {room.isPublic ? 'Public' : 'Friends Only'} ·{' '}
            <span className="tabular-nums">
              {room.playerUids.length}/{room.maxPlayers} joined
            </span>
          </p>
        </div>

        {/* Big Copyable Room Code */}
        <div className="rounded-xl bg-[#072B59]/90 border-2 border-[#FFD74E]/60 p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold text-[#FFE066]">Share Room Code</div>
            <div
              className="mt-0.5 text-3xl font-mono font-bold tracking-[0.18em] text-white"
              data-testid="lobby-room-code"
            >
              {room.roomCode}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FFD23F] hover:bg-[#FFDD6B] text-[#0B254A] text-xs font-bold shrink-0"
          >
            {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiedCode ? 'Copied' : 'Copy'}
          </button>
        </div>

        {/* Seat List */}
        <div className="grid grid-cols-2 gap-2.5">
          {TURN_ORDER.map((color) => {
            const seat = room.seats[color];
            const meta = PLAYER_META[color];
            const isSeatHost = seat?.uid === room.hostUid;
            const voicePeer = seat
              ? voicePeers.find((p) => p.uid === seat.uid)
              : undefined;
            return (
              <div
                key={color}
                className={`rounded-xl px-3 py-2.5 border flex items-center justify-between gap-2 ${
                  seat
                    ? 'bg-[#0C4D99] border-[#F5CE62]/65'
                    : 'bg-[#06244A]/55 border-white/15 border-dashed'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-4 h-4 rounded-full border-2 border-white shrink-0"
                    style={{
                      backgroundColor: meta.primary,
                      opacity: seat ? 1 : 0.35,
                    }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {seat ? seat.name : 'Waiting…'}
                    </div>
                    <div className="text-[10px] text-[#CBE2FF]">
                      {seat ? (isSeatHost ? 'Host' : seat.friendId) : meta.label}
                    </div>
                  </div>
                </div>
                {voicePeer && (
                  <span
                    title={voicePeer.muted ? 'Mic muted' : 'In voice call'}
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border border-white/60 ${
                      voicePeer.muted
                        ? 'bg-[#C92A2A] text-white'
                        : 'bg-[#119E43] text-white'
                    }`}
                  >
                    {voicePeer.muted ? (
                      <MicOff className="w-3 h-3" />
                    ) : (
                      <Mic className="w-3 h-3" />
                    )}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Quick Invite Saved Friends */}
        {friends.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-white/15 pt-3">
            <span className="text-xs font-bold text-[#FFE066]">Invite Friends</span>
            <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto">
              {friends
                .filter((f) => !room.playerUids.includes(f.friendUid))
                .map((f) => {
                  const sent = invitedUids.has(f.friendUid);
                  return (
                    <div
                      key={f.friendUid}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#072B59]/75 border border-white/12 text-xs"
                    >
                      <span className="font-bold text-white truncate">
                        {f.displayName}{' '}
                        <span className="font-mono text-[#FFD74E] font-normal">
                          {f.friendId}
                        </span>
                      </span>
                      <button
                        type="button"
                        disabled={sent}
                        onClick={() => void handleInviteFriend(f)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-bold shrink-0 ${
                          sent
                            ? 'bg-[#119E43]/70 text-white'
                            : 'bg-[#FFD23F] text-[#0B254A] hover:bg-[#FFDD6B]'
                        }`}
                      >
                        <Send className="w-3 h-3" />
                        {sent ? 'Sent' : 'Invite'}
                      </button>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {(errorMsg || voiceError) && (
          <p className="text-xs text-[#FFE0E0] bg-[#8E1E1B]/80 px-3 py-2 rounded-lg text-center">
            {voiceError ?? errorMsg}
          </p>
        )}

        {/* Actions */}
        <div className="flex flex-col gap-2">
          {isHost ? (
            <button
              type="button"
              disabled={!canStart}
              onClick={onStartMatch}
              className="w-full py-3 rounded-xl bg-[#FFD23F] hover:bg-[#FFDD6B] text-[#0B254A] font-bold text-base shadow-[0_4px_0_#A67700] disabled:opacity-50 disabled:shadow-none"
            >
              {canStart ? 'Start Online Match' : 'Waiting for a friend to join…'}
            </button>
          ) : (
            <div className="py-2 text-center text-sm font-semibold text-[#FFE066]">
              Waiting for host to start the match…
            </div>
          )}

          {/* Voice Call Controls */}
          <div className="flex items-center gap-2">
            {!voiceJoined ? (
              <button
                type="button"
                disabled={voiceJoining}
                onClick={onToggleVoice}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#119E43] hover:bg-[#17B34E] text-white font-bold text-sm border border-[#F5CE62]/75 disabled:opacity-60"
              >
                <Phone className="w-4 h-4" />
                {voiceJoining
                  ? 'Connecting Mic…'
                  : voicePeers.length > 0
                    ? `Join Voice (${voicePeers.length} live)`
                    : 'Start Voice Call'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onToggleMicMute}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl font-bold text-sm border ${
                    micMuted
                      ? 'bg-[#C92A2A] hover:bg-[#DF3737] text-white border-[#FF9A9C]'
                      : 'bg-[#119E43] hover:bg-[#17B34E] text-white border-[#8CF5B1]'
                  }`}
                >
                  {micMuted ? (
                    <>
                      <MicOff className="w-4 h-4" /> Mic Muted
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4" /> Mic Live
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onToggleVoice}
                  aria-label="Leave voice call"
                  className="px-3.5 py-2.5 rounded-xl bg-[#8E1E1B] hover:bg-[#A62521] text-white font-bold text-sm border border-[#FF9A9C]/50 inline-flex items-center gap-1"
                >
                  <PhoneOff className="w-4 h-4" />
                  End
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenChat}
              className="relative flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#0C4D99] hover:bg-[#1460B8] text-white font-bold text-sm border border-[#F5CE62]/65"
            >
              <MessageCircle className="w-4 h-4 text-[#FFD74E]" />
              Chat
              {unreadChatCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#E5262B] text-[10px] leading-none font-bold text-white border border-white tabular-nums">
                  {unreadChatCount > 9 ? '9+' : unreadChatCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={onLeave}
              className="flex-1 py-2.5 rounded-xl bg-[#0A3E7A] hover:bg-[#1051A0] text-[#D6E8FF] font-semibold text-sm border border-white/15"
            >
              {isHost ? 'Cancel Room' : 'Leave Room'}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
