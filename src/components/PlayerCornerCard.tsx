import { Bot, MessageCircle, Mic, MicOff, User } from 'lucide-react';
import { getPlayerCompletionCount } from '../game/ludoEngine';
import { PLAYER_META, PlayerColor, PlayerState } from '../game/types';
import { type VoicePeerStatus } from '../game/voiceUtils';
import { DiceView } from './DiceView';

interface PlayerCornerCardProps {
  color: PlayerColor;
  player: PlayerState | undefined;
  side: 'left' | 'right';
  isActive: boolean;
  isTop: boolean;
  diceValue: number | null;
  rolling: boolean;
  canRoll: boolean;
  onRoll: () => void;
  speechText?: string | null;
  onOpenQuickChat?: () => void;
  showChatButton?: boolean;
  voiceStatus?: VoicePeerStatus;
}

function SeatAvatar({ color, isBot }: { color: PlayerColor; isBot: boolean }) {
  const bgMap: Record<PlayerColor, string> = {
    red: '#7FC5F0',
    green: '#56B86C',
    yellow: '#F2C96B',
    blue: '#A4C2DC',
  };
  const shirtMap: Record<PlayerColor, string> = {
    red: '#D62828',
    green: '#147A38',
    yellow: '#B57B00',
    blue: '#14589E',
  };

  return (
    <svg viewBox="0 0 64 64" className="w-full h-full block" aria-hidden="true">
      <rect width="64" height="64" fill={bgMap[color]} />
      {isBot ? (
        <g>
          {/* Friendly retro bot portrait */}
          <line x1="32" y1="8" x2="32" y2="18" stroke="#1E2B40" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="32" cy="8" r="4" fill="#FFD147" stroke="#1E2B40" strokeWidth="2" />
          <rect x="14" y="18" width="36" height="28" rx="9" fill="#F2F6FC" stroke="#1E2B40" strokeWidth="3" />
          <circle cx="25" cy="31" r="4.2" fill={shirtMap[color]} />
          <circle cx="39" cy="31" r="4.2" fill={shirtMap[color]} />
          <path d="M25 39 Q32 43 39 39" stroke="#1E2B40" strokeWidth="2.8" fill="none" strokeLinecap="round" />
          <path d="M16 64 C16 51 24 47 32 47 C40 47 48 51 48 64" fill={shirtMap[color]} />
        </g>
      ) : (
        <g>
          {/* Clean player portrait */}
          <path d="M10 64 C10 49 20 43 32 43 C44 43 54 49 54 64" fill={shirtMap[color]} />
          <circle cx="32" cy="27" r="13" fill="#F2C8A0" stroke="#4D2F1C" strokeWidth="2" />
          <path d="M19 26 C19 15 24 11 32 11 C40 11 45 15 45 26 C41 21 36 19 32 19 C28 19 23 21 19 26 Z" fill="#3B2418" />
          <circle cx="27" cy="27" r="1.9" fill="#2A1B12" />
          <circle cx="37" cy="27" r="1.9" fill="#2A1B12" />
          <path d="M27.5 33 Q32 36.5 36.5 33" stroke="#8C4E32" strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

export function PlayerCornerCard({
  color,
  player,
  side,
  isActive,
  isTop,
  diceValue,
  rolling,
  canRoll,
  onRoll,
  speechText,
  onOpenQuickChat,
  showChatButton = false,
  voiceStatus = 'off',
}: PlayerCornerCardProps) {
  const meta = PLAYER_META[color];
  if (!player) {
    return <div className="min-w-[140px] sm:min-w-[168px] opacity-0 pointer-events-none" aria-hidden="true" />;
  }

  const homeCount = getPlayerCompletionCount(player);
  const avatarBlock = (
    <div className="flex flex-col items-center shrink-0">
      <div
        className={`relative w-11 h-11 sm:w-14 sm:h-14 rounded-[8px] overflow-hidden border-[3px] transition-all ${
          voiceStatus === 'speaking'
            ? 'border-[#3EF05D] ring-2 ring-[#3EF05D]/80 shadow-[0_0_16px_rgba(62,240,93,0.9)]'
            : isActive
              ? 'border-[#3EF05D] shadow-[0_0_0_2px_rgba(62,240,93,0.45),0_0_12px_rgba(62,240,93,0.65)]'
              : 'border-[#F4D47A]'
        }`}
      >
        <SeatAvatar color={color} isBot={player.isBot} />
        {voiceStatus !== 'off' && (
          <span
            aria-label={
              voiceStatus === 'muted'
                ? `${player.name} mic muted`
                : voiceStatus === 'speaking'
                  ? `${player.name} speaking`
                  : `${player.name} in voice call`
            }
            className={`absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full flex items-center justify-center border border-white shadow ${
              voiceStatus === 'muted'
                ? 'bg-[#C92A2A] text-white'
                : voiceStatus === 'speaking'
                  ? 'bg-[#17B34E] text-white animate-pulse'
                  : 'bg-[#0C4D99] text-[#9FF2B2]'
            }`}
          >
            {voiceStatus === 'muted' ? (
              <MicOff className="w-2.5 h-2.5" />
            ) : (
              <Mic className="w-2.5 h-2.5" />
            )}
          </span>
        )}
      </div>
      <div className="mt-1 max-w-[74px] sm:max-w-[84px] flex items-center gap-0.5 text-[10px] sm:text-[11px] font-bold text-white leading-tight">
        <span className="truncate" title={player.name}>
          {player.name}
        </span>
        {player.isBot ? (
          <Bot className="w-2.5 h-2.5 text-[#F6D574] shrink-0" aria-hidden="true" />
        ) : (
          <User className="w-2.5 h-2.5 text-[#9FF2B2] shrink-0" aria-hidden="true" />
        )}
      </div>
    </div>
  );

  const diceAndPips = (
    <div className="flex flex-col items-center justify-center gap-1.5">
      <div
        className={`w-[50px] h-[50px] sm:w-[58px] sm:h-[58px] rounded-[11px] flex items-center justify-center border-2 transition-colors ${
          isActive
            ? 'bg-[#093268]/90 border-[#F7D15C]'
            : 'bg-[#E9D1CC]/85 border-[#D7B3AA]'
        }`}
      >
        {isActive ? (
          <DiceView
            value={diceValue}
            rolling={rolling}
            canRoll={canRoll}
            accentColor={meta.primary}
            onRoll={onRoll}
            ariaLabel={
              canRoll
                ? `Roll dice for ${player.name}`
                : `Dice showing ${diceValue ?? 6}`
            }
            size="sm"
          />
        ) : (
          <span className="text-[10px] font-bold text-[#8E6F68] tabular-nums">
            {player.finishedRank ? `#${player.finishedRank}` : ''}
          </span>
        )}
      </div>

      {/* 4-dot Home Progress Socket Strip */}
      <div
        className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#06244A]/80 border border-[#D4B15B]/45"
        aria-label={`${player.name} tokens home: ${homeCount} of 4`}
      >
        {[0, 1, 2, 3].map((idx) => (
          <span
            key={idx}
            className="w-2 h-2 rounded-full transition-colors"
            style={{
              backgroundColor: idx < homeCount ? '#45EC66' : 'rgba(255,255,255,0.22)',
              boxShadow: idx < homeCount ? '0 0 6px #45EC66' : 'none',
            }}
          />
        ))}
      </div>
    </div>
  );

  return (
    <div className="relative flex items-center gap-2">
      {/* Speech bubble when player taps quick reaction */}
      {speechText && (
        <div
          className={`absolute z-30 whitespace-nowrap px-2.5 py-1 rounded-xl bg-white text-[#122646] text-xs font-bold shadow-[0_6px_16px_rgba(0,0,0,0.38)] border-2 border-[#0E4A96] ${
            isTop ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
          } ${side === 'left' ? 'left-1' : 'right-1'}`}
        >
          {speechText}
        </div>
      )}

      {/* Bouncing golden arrow indicator when right-side card needs to roll */}
      {side === 'right' && canRoll && (
        <div
          aria-hidden="true"
          className="animate-arrow-nudge-right text-[#FFD13B] drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] shrink-0"
        >
          <svg width="26" height="26" viewBox="0 0 28 28" fill="none">
            <path
              d="M3 9H15V3L26 14L15 25V19H3V9Z"
              fill="#FFD13B"
              stroke="#7F4600"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}

      {/* Glossy Royal Blue Gold-Rimmed Corner Card */}
      <div
        data-testid={`player-card-${color}`}
        className={`relative flex items-center gap-2 sm:gap-2.5 px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-[14px] border-[2.5px] transition-all shadow-[0_8px_20px_rgba(0,0,0,0.45)] ${
          isActive
            ? 'bg-gradient-to-b from-[#1778CF] to-[#0A4A94] border-[#FFE066] ring-2 ring-[#3EF05D]/55'
            : 'bg-gradient-to-b from-[#105BA6] to-[#083B77] border-[#D8B557]/85 opacity-92'
        }`}
      >
        {/* Subtle top gloss line */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 top-0.5 h-[2px] rounded-full bg-white/30"
        />

        {side === 'left' ? (
          <>
            {avatarBlock}
            {diceAndPips}
          </>
        ) : (
          <>
            {diceAndPips}
            {avatarBlock}
          </>
        )}

        {/* Quick-chat trigger bubble for active human players */}
        {showChatButton && onOpenQuickChat && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenQuickChat();
            }}
            aria-label={`Quick message for ${player.name}`}
            className={`absolute w-6 h-6 rounded-full bg-white text-[#1052A1] border-2 border-[#0B3C7A] shadow-md flex items-center justify-center hover:scale-105 active:scale-95 transition-transform ${
              isTop ? '-top-2.5' : '-bottom-2.5'
            } ${side === 'left' ? '-left-2' : '-right-2'}`}
          >
            <MessageCircle className="w-3.5 h-3.5 fill-current" />
          </button>
        )}
      </div>

      {/* Bouncing golden arrow indicator when left-side card needs to roll */}
      {side === 'left' && canRoll && (
        <div
          aria-hidden="true"
          className="animate-arrow-nudge-left text-[#FFD13B] drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] shrink-0"
        >
          <svg width="26" height="26" viewBox="0 0 28 28" fill="none">
            <path
              d="M25 9H13V3L2 14L13 25V19H25V9Z"
              fill="#FFD13B"
              stroke="#7F4600"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}
    </div>
  );
}
