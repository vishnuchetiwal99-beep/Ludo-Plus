import { Trophy } from 'lucide-react';
import { getPlayerCompletionCount } from '../game/ludoEngine';
import { GameState, PersistedStats, PLAYER_META } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

export function PauseModal({ onResume, onRestart, onMainMenu }: PauseModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#04142E]/72"
    >
      <div className="w-full max-w-sm rounded-2xl bg-gradient-to-b from-[#1366BD] to-[#083770] border-[3px] border-[#F8D258] p-7 shadow-[0_24px_64px_rgba(0,0,0,0.68)] animate-modal-enter">
        <h2
          id="pause-title"
          className="font-display text-3xl font-bold text-white text-center drop-shadow"
        >
          Game Paused
        </h2>
        <p className="mt-2 text-sm text-[#D6E8FF] text-center">
          Your board is saved right where you left it.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 px-5 rounded-xl bg-[#FFD23F] hover:bg-[#FFDD6B] active:scale-[0.99] text-[#0B254A] font-bold text-base shadow-[0_4px_0_#A67700] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Resume Game
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 px-5 rounded-xl bg-[#0D4D97] hover:bg-[#125CB0] text-white font-semibold text-sm border border-[#F5CF61]/55 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE066]"
          >
            Restart Match
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="w-full py-2.5 px-5 rounded-xl text-[#D4E7FF] hover:text-white hover:bg-[#0A3E7A] font-medium text-sm transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE066]"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

interface VictoryModalProps {
  state: GameState;
  stats: PersistedStats;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

export function VictoryModal({
  state,
  stats,
  onPlayAgain,
  onMainMenu,
}: VictoryModalProps) {
  const winnerPlayer = state.players.find((p) => p.color === state.winner) ?? state.players[0];
  const winnerMeta = PLAYER_META[winnerPlayer.color];
  const totalCaptures = state.players.reduce((sum, p) => sum + p.captures, 0);
  const totalSixes = state.players.reduce((sum, p) => sum + p.sixesRolled, 0);

  const rankedPlayers = [...state.players].sort(
    (a, b) => (a.finishedRank ?? 99) - (b.finishedRank ?? 99),
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#04142E]/78"
    >
      <div className="w-full max-w-md rounded-2xl bg-gradient-to-b from-[#1366BD] to-[#083770] border-[3px] border-[#F8D258] p-7 shadow-[0_28px_72px_rgba(0,0,0,0.75)] animate-modal-enter">
        <div className="flex flex-col items-center text-center">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center mb-3 border-[3px] border-[#FFE066] shadow-[0_8px_24px_rgba(0,0,0,0.4)]"
            style={{ backgroundColor: winnerMeta.primary }}
          >
            <Trophy className="w-8 h-8" style={{ color: winnerMeta.textOnPrimary }} />
          </div>
          <h2
            id="victory-title"
            className="font-display text-3xl font-bold text-white drop-shadow"
          >
            {winnerPlayer.name} Wins
          </h2>
          <p className="mt-1 text-sm text-[#D6E8FF]">
            {state.mode === 'plus' ? 'Ludo Plus' : 'Classic Ludo'} · {state.turnNumber} turns played
          </p>
        </div>

        <div className="mt-5 border-t border-b border-white/20 divide-y divide-white/12">
          {rankedPlayers.map((p, idx) => {
            const meta = PLAYER_META[p.color];
            const homeCount = getPlayerCompletionCount(p);
            return (
              <div
                key={p.color}
                className="flex items-center justify-between py-2.5 text-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-6 text-[#FFD74E] font-bold tabular-nums">
                    #{idx + 1}
                  </span>
                  <span
                    className="w-4 h-4 rounded-full shrink-0 border-2 border-white"
                    style={{ backgroundColor: meta.primary }}
                    aria-hidden="true"
                  />
                  <span className="font-bold text-white truncate">
                    {p.name}
                  </span>
                  <span className="text-xs text-[#B9D6FB] shrink-0">
                    {p.isBot ? 'Bot' : 'Player'}
                  </span>
                </div>
                <span className="text-xs text-[#E3F0FF] tabular-nums shrink-0">
                  {homeCount}/4 home · {p.captures} cap
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3 text-center">
          <div className="py-2.5 rounded-xl bg-[#072B59]/85 border border-white/15">
            <div className="text-xl font-bold text-[#FFD74E] tabular-nums">
              {totalCaptures}
            </div>
            <div className="text-[11px] text-[#C8E0FF]">Captures</div>
          </div>
          <div className="py-2.5 rounded-xl bg-[#072B59]/85 border border-white/15">
            <div className="text-xl font-bold text-[#FFD74E] tabular-nums">
              {totalSixes}
            </div>
            <div className="text-[11px] text-[#C8E0FF]">Sixes Rolled</div>
          </div>
          <div className="py-2.5 rounded-xl bg-[#072B59]/85 border border-white/15">
            <div className="text-xl font-bold text-[#FFD74E] tabular-nums">
              {stats.humanWins}
            </div>
            <div className="text-[11px] text-[#C8E0FF]">Total Wins</div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="w-full py-3 px-5 rounded-xl bg-[#FFD23F] hover:bg-[#FFDD6B] active:scale-[0.99] text-[#0B254A] font-bold text-base shadow-[0_4px_0_#A67700] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Play Again
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="w-full py-2.5 px-5 rounded-xl text-[#D4E7FF] hover:text-white hover:bg-[#0A3E7A] font-medium text-sm transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE066]"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
