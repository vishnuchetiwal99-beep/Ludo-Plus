import { FormEvent, useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import {
  MAX_CHAT_MESSAGE_LENGTH,
  type RoomMessage,
  sanitizeChatMessage,
} from '../game/onlineTypes';
import { PLAYER_META } from '../game/types';

const CHAT_QUICK_PHRASES = [
  'Nice roll!',
  'Lucky 6!',
  'Good move!',
  'Haha!',
  'Hurry!',
  'GG!',
];

interface RoomChatDrawerProps {
  roomCode: string;
  playerCount: number;
  myUid: string;
  messages: RoomMessage[];
  onSend: (text: string) => Promise<void>;
  onClose: () => void;
}

function formatMessageTime(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function RoomChatDrawer({
  roomCode,
  playerCount,
  myUid,
  messages,
  onSend,
  onClose,
}: RoomChatDrawerProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  useEffect(() => {
    const id = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(id);
  }, []);

  const submitText = async (raw: string) => {
    const cleaned = sanitizeChatMessage(raw);
    if (!cleaned || sending) return;
    setSending(true);
    setErrorMsg(null);
    try {
      await onSend(cleaned);
      setDraft('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Message could not be sent.',
      );
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitText(draft);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-end sm:justify-end bg-black/45 sm:bg-transparent sm:pointer-events-none p-2 sm:p-4"
      role="dialog"
      aria-label="Room Chat"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pointer-events-auto w-full sm:w-[340px] max-h-[72vh] sm:max-h-[500px] rounded-2xl bg-gradient-to-b from-[#1366BD] to-[#083770] border-[3px] border-[#F8D258] shadow-[0_24px_64px_rgba(0,0,0,0.72)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-3.5 py-2.5 border-b border-white/15 bg-[#072B59]/55 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <MessageCircle className="w-4 h-4 text-[#FFD74E] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold leading-tight text-white truncate">
                Room Chat
              </h2>
              <p className="text-[11px] text-[#CFE4FF] tabular-nums">
                {roomCode} · {playerCount} players
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close room chat"
            className="w-8 h-8 rounded-lg bg-[#0A3E7A] hover:bg-[#1460B8] border border-white/20 text-white flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Message List */}
        <div className="flex-1 min-h-[180px] overflow-y-auto px-3 py-3 flex flex-col gap-2 bg-[#06244A]/45">
          {messages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 gap-1.5">
              <MessageCircle className="w-7 h-7 text-[#FFD74E]/70" />
              <p className="text-xs font-semibold text-white/90">
                Say hi to the table!
              </p>
              <p className="text-[11px] text-[#CFE4FF]/85">
                Type a message below or tap a quick phrase.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.senderUid === myUid;
              const meta = PLAYER_META[msg.senderColor];
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col max-w-[86%] ${
                    isMine ? 'self-end items-end' : 'self-start items-start'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-0.5 px-1">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/90 shrink-0"
                      style={{ backgroundColor: meta.primary }}
                    />
                    <span className="text-[10px] font-bold text-[#DCEBFF] truncate max-w-[140px]">
                      {isMine ? 'You' : msg.senderName}
                    </span>
                    <span className="text-[10px] text-[#A8C9F2] tabular-nums">
                      {formatMessageTime(msg.createdAtMs)}
                    </span>
                  </div>
                  <div
                    className={`rounded-2xl px-3 py-1.5 text-xs leading-snug break-words shadow-sm ${
                      isMine
                        ? 'bg-[#FFD23F] text-[#0B254A] font-medium rounded-br-sm'
                        : 'bg-[#0C4D99] text-white border border-white/15 rounded-bl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {/* Quick Phrases Strip */}
        <div className="px-2.5 pt-2 pb-1.5 border-t border-white/10 bg-[#083063]/70 flex items-center gap-1.5 overflow-x-auto">
          {CHAT_QUICK_PHRASES.map((phrase) => (
            <button
              key={phrase}
              type="button"
              disabled={sending}
              onClick={() => void submitText(phrase)}
              className="px-2.5 py-1 rounded-lg bg-[#0E54A6] hover:bg-[#196FD0] border border-[#F5CE62]/45 text-[11px] font-bold text-white whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {phrase}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div className="px-3 py-1.5 bg-[#8E1E1B]/90 text-[11px] text-white text-center">
            {errorMsg}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="px-2.5 py-2.5 bg-[#072B59]/90 border-t border-white/15 flex items-center gap-2"
        >
          <input
            ref={inputRef}
            type="text"
            value={draft}
            maxLength={MAX_CHAT_MESSAGE_LENGTH}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Type a message…"
            aria-label="Chat message"
            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#041D3E] border border-[#F5CE62]/45 focus:border-[#FFD74E] text-xs text-white placeholder:text-[#8FB4DF] outline-none"
          />
          <button
            type="submit"
            disabled={sending || !sanitizeChatMessage(draft)}
            aria-label="Send message"
            className="w-9 h-9 rounded-xl bg-[#FFD23F] hover:bg-[#FFDD6B] text-[#0B254A] flex items-center justify-center shrink-0 shadow active:scale-95 disabled:opacity-45 transition-transform"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
