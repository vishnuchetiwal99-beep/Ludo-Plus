import { Bot, User, Volume2, VolumeX } from 'lucide-react';
import { applyPresetSeatMode } from '../game/ludoEngine';
import {
  GameMode,
  GameState,
  MatchConfig,
  PersistedStats,
  PLAYER_META,
  PlayerColor,
  SeatType,
  TURN_ORDER,
} from '../game/types';
import { LudoBoard } from './LudoBoard';
import { LudoEmblem } from './LudoEmblem';

interface TitleScreenProps {
  config: MatchConfig;
  previewState: GameState;
  stats: PersistedStats;
  muted: boolean;
  friendId?: string | null;
  inviteCount?: number;
  onChangeConfig: (next: MatchConfig) => void;
  onToggleMute: () => void;
  onStart: () => void;
  onOpenOnline: () => void;
}

const SEAT_CYCLE: Record<SeatType, SeatType> = {
  human: 'bot',
  bot: 'off',
  off: 'human',
};

export function TitleScreen({
  config,
  previewState,
  stats,
  muted,
  friendId,
  inviteCount = 0,
  onChangeConfig,
  onToggleMute,
  onStart,
  onOpenOnline,
}: TitleScreenProps) {
  const activeSeatCount = TURN_ORDER.filter((c) => config.seats[c] !== 'off').length;

  const setMode = (mode: GameMode) => {
    onChangeConfig({ ...config, mode });
  };

  const applyPreset = (preset: '2p-bots' | '4p-bots' | '2p-local' | '4p-local') => {
    const seats = applyPresetSeatMode(preset);
    const names = { ...config.names };
    if (preset === '2p-local' || preset === '4p-local') {
      names.red = 'Player 1';
      names.green = 'Player 2';
      names.yellow = preset === '2p-local' ? 'Player 2' : 'Player 3';
      names.blue = 'Player 4';
    } else {
      names.red = 'You';
      names.green = 'Arjun Bot';
      names.yellow = 'Meera Bot';
      names.blue = 'Kabir Bot';
    }
    onChangeConfig({ ...config, seats, names });
  };

  const cycleSeat = (color: PlayerColor) => {
    const current = config.seats[color];
    let next = SEAT_CYCLE[current];
    if (next === 'off' && activeSeatCount <= 2) {
      next = 'human';
    }
    const nextNames = { ...config.names };
    if (next === 'bot' && !nextNames[color].includes('Bot')) {
      nextNames[color] = `${PLAYER_META[color].label} Bot`;
    } else if (next === 'human' && nextNames[color].includes('Bot')) {
      nextNames[color] = color === 'red' ? 'You' : PLAYER_META[color].label;
    }
    onChangeConfig({
      ...config,
      seats: { ...config.seats, [color]: next },
      names: nextNames,
    });
  };

  const isPreset = (preset: '2p-bots' | '4p-bots' | '2p-local' | '4p-local') => {
    const target = applyPresetSeatMode(preset);
    return TURN_ORDER.every((c) => config.seats[c] === target[c]);
  };

  return (
    <main className="relative min-h-screen w-full flex flex-col justify-between px-5 py-5 sm:px-10 sm:py-8">
      {/* Subtle sound toggle tucked top-right */}
      <button
        type="button"
        onClick={(e) => {
          e.currentTarget.blur();
          onToggleMute();
        }}
        aria-label={muted ? 'Unmute sound' : 'Mute sound'}
        className="fixed top-4 right-4 sm:top-6 sm:right-6 z-20 w-10 h-10 rounded-xl bg-[#0D4E9C]/90 border-2 border-[#F5CE62]/70 text-white hover:bg-[#1464BE] flex items-center justify-center shadow-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
      </button>

      {/* Main Split Stage */}
      <div className="my-auto mx-auto w-full max-w-6xl grid grid-cols-1 lg:grid-cols-[minmax(340px,450px)_minmax(320px,530px)] items-center justify-center gap-8 lg:gap-14">
        <section className="flex flex-col items-start gap-5">
          <div>
            <LudoEmblem />
            <p className="mt-2.5 text-[15px] leading-relaxed text-[#D8EBFF] max-w-[38ch]">
              Classic Ludo board with glossy pin tokens, smart bots, local pass-and-play, online rooms, and Friendship ID invites.
            </p>
            {(stats.matchesPlayed > 0 || friendId) && (
              <p className="mt-1.5 text-xs text-[#F9DC75] font-semibold tabular-nums">
                {friendId ? `Your ID: ${friendId}` : ''}
                {friendId && stats.matchesPlayed > 0 ? ' · ' : ''}
                {stats.matchesPlayed > 0
                  ? `${stats.matchesPlayed} played · ${stats.humanWins} wins · ${stats.totalCaptures} captures`
                  : ''}
              </p>
            )}
          </div>

          <div className="w-full rounded-2xl bg-gradient-to-b from-[#115EB3] to-[#083A76] border-[3px] border-[#F8D258] p-5 shadow-[0_18px_48px_rgba(0,0,0,0.48)] flex flex-col gap-4">
            {/* Mode Switch */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-[#FFE066]">
                Rules Mode
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#072B59]">
                <button
                  type="button"
                  onClick={() => setMode('plus')}
                  className={`py-2 px-3 rounded-lg text-sm font-bold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    config.mode === 'plus'
                      ? 'bg-[#FFD23F] text-[#0B254A]'
                      : 'text-[#C8E0FF] hover:text-white'
                  }`}
                >
                  Ludo Plus
                </button>
                <button
                  type="button"
                  onClick={() => setMode('classic')}
                  className={`py-2 px-3 rounded-lg text-sm font-bold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    config.mode === 'classic'
                      ? 'bg-[#FFD23F] text-[#0B254A]'
                      : 'text-[#C8E0FF] hover:text-white'
                  }`}
                >
                  Classic
                </button>
              </div>
              <p className="text-xs text-[#CFE4FF]">
                {config.mode === 'plus'
                  ? 'Includes +2 Boost bends and Bonus Roll corners.'
                  : 'Traditional rules with 8 star & start safe zones.'}
              </p>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-[#FFE066]">
                Match Setup
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['4p-bots', '1 vs 3 Bots'],
                    ['2p-bots', '1 vs 1 Bot'],
                    ['2p-local', '2P Local'],
                    ['4p-local', '4P Local'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => applyPreset(id)}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold border-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      isPreset(id)
                        ? 'bg-[#1974D4] border-[#FFD23F] text-white'
                        : 'bg-[#083061] border-white/18 text-[#D1E5FF] hover:border-[#FFD23F]/65 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Seat Toggles */}
            <div className="grid grid-cols-2 gap-2">
              {TURN_ORDER.map((color) => {
                const seat = config.seats[color];
                const meta = PLAYER_META[color];
                const seatLabel =
                  seat === 'human' ? 'Player' : seat === 'bot' ? 'Bot' : 'Off';
                return (
                  <button
                    key={color}
                    type="button"
                    onClick={() => cycleSeat(color)}
                    aria-label={`${meta.label} seat: ${seatLabel}. Click to change`}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-bold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                      seat === 'off'
                        ? 'bg-[#07264D]/65 border-white/12 text-[#7BA0CE]'
                        : 'bg-[#0C4C95] border-[#F5CF61]/50 text-white hover:border-[#FFD23F]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-full shrink-0 border-2 border-white"
                        style={{
                          backgroundColor: meta.primary,
                          opacity: seat === 'off' ? 0.35 : 1,
                        }}
                        aria-hidden="true"
                      />
                      <span>{meta.label}</span>
                    </span>
                    <span className="flex items-center gap-1 text-[#FFE17A]">
                      {seat === 'human' && <User className="w-3 h-3" />}
                      {seat === 'bot' && <Bot className="w-3 h-3" />}
                      <span>{seatLabel}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Primary & Online CTAs */}
            <div className="mt-1 flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onStart}
                className="w-full py-3.5 px-6 rounded-xl bg-[#FFD23F] hover:bg-[#FFDD6B] active:scale-[0.99] text-[#0B254A] font-bold text-base shadow-[0_5px_0_#A67700,0_10px_22px_rgba(0,0,0,0.35)] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Play Game
              </button>
              <button
                type="button"
                onClick={onOpenOnline}
                className="w-full py-2.5 px-5 rounded-xl bg-[#119E43] hover:bg-[#17B34E] active:scale-[0.99] text-white font-bold text-sm border border-[#79F2A6]/45 shadow-[0_4px_0_#0A672B] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Play Online & Friends{inviteCount > 0 ? ` (${inviteCount})` : ''}
              </button>
            </div>
          </div>
        </section>

        {/* Live Classic White Ludo Plus Board Showcase */}
        <section className="w-full max-w-[460px] lg:max-w-[530px] mx-auto hidden sm:block">
          <div className="transition-transform duration-500 lg:rotate-[1deg] hover:rotate-0">
            <LudoBoard
              state={previewState}
              interactive={false}
              hopAnim={null}
              popup={null}
              burst={null}
              shaking={false}
              onTokenClick={() => {}}
            />
          </div>
        </section>
      </div>

      <p className="mt-5 text-center text-xs text-[#C1DCF9]">
        Space Roll Dice · 1–4 Move Token · Esc Pause · M Mute
      </p>
    </main>
  );
}
