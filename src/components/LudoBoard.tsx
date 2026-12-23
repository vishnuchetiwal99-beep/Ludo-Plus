import { useMemo } from 'react';
import {
  getGridPointForProgress,
  getPowerTileAt,
  getStartOwner,
  HOME_STRETCH,
  OUTER_TRACK,
  STAR_SAFE_INDICES,
  YARD_SLOTS,
} from '../game/boardGeometry';
import {
  GameState,
  GridPoint,
  HOME_PROGRESS,
  PLAYER_META,
  PlayerColor,
  TURN_ORDER,
} from '../game/types';

export interface ActiveHopAnimation {
  color: PlayerColor;
  tokenId: number;
  point: GridPoint;
  stepKey: number;
}

export interface BoardPopup {
  id: number;
  text: string;
  point: GridPoint;
  color: string;
}

export interface BoardBurst {
  id: number;
  point: GridPoint;
  color: string;
}

interface LudoBoardProps {
  state: GameState;
  interactive: boolean;
  hopAnim: ActiveHopAnimation | null;
  popup: BoardPopup | null;
  burst: BoardBurst | null;
  shaking: boolean;
  onTokenClick: (tokenId: number) => void;
}

const CELL = 100;

function cellCenter(pt: GridPoint): { cx: number; cy: number } {
  return { cx: (pt.x + 0.5) * CELL, cy: (pt.y + 0.5) * CELL };
}

function getYardOrigin(color: PlayerColor): { x: number; y: number } {
  if (color === 'red') return { x: 0, y: 0 };
  if (color === 'green') return { x: 900, y: 0 };
  if (color === 'yellow') return { x: 900, y: 900 };
  return { x: 0, y: 900 };
}

function renderFivePointStar(cx: number, cy: number, outerR: number, innerR: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI * i) / 5 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push(`${(cx + Math.cos(angle) * r).toFixed(1)},${(cy + Math.sin(angle) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}

const BURST_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

interface PositionedToken {
  color: PlayerColor;
  tokenId: number;
  cx: number;
  cy: number;
  scale: number;
  isValid: boolean;
  isActiveColor: boolean;
  isFinished: boolean;
  isHopping: boolean;
  zOrder: number;
}

export function LudoBoard({
  state,
  interactive,
  hopAnim,
  popup,
  burst,
  shaking,
  onTokenClick,
}: LudoBoardProps) {
  const activePlayer = state.players[state.activePlayerIndex];

  const playerMap = useMemo(() => {
    const map = new Map<PlayerColor, (typeof state.players)[number]>();
    for (const p of state.players) {
      map.set(p.color, p);
    }
    return map;
  }, [state.players]);

  const positionedTokens = useMemo<PositionedToken[]>(() => {
    const raw: Array<{
      color: PlayerColor;
      tokenId: number;
      pt: GridPoint;
      key: string;
      isValid: boolean;
      isActiveColor: boolean;
      isFinished: boolean;
      isHopping: boolean;
    }> = [];

    for (const p of state.players) {
      const isActiveColor = activePlayer?.color === p.color;
      for (const tok of p.tokens) {
        const isHopping =
          hopAnim !== null && hopAnim.color === p.color && hopAnim.tokenId === tok.id;
        const pt = isHopping
          ? hopAnim!.point
          : getGridPointForProgress(p.color, tok.progress, tok.id);
        const isValid =
          interactive &&
          isActiveColor &&
          state.phase === 'move' &&
          state.validTokenIds.includes(tok.id);
        const isFinished = tok.progress === HOME_PROGRESS;
        const key =
          tok.progress < 0 || isFinished || isHopping
            ? `${p.color}-${tok.id}-solo`
            : `${Math.round(pt.x * 10)}_${Math.round(pt.y * 10)}`;

        raw.push({
          color: p.color,
          tokenId: tok.id,
          pt,
          key,
          isValid,
          isActiveColor,
          isFinished,
          isHopping,
        });
      }
    }

    const groups = new Map<string, typeof raw>();
    for (const item of raw) {
      const list = groups.get(item.key) ?? [];
      list.push(item);
      groups.set(item.key, list);
    }

    const result: PositionedToken[] = [];
    for (const list of groups.values()) {
      const count = list.length;
      list.forEach((item, idx) => {
        const base = cellCenter(item.pt);
        let dx = 0;
        let dy = 0;
        let scale = item.isFinished ? 0.56 : 1;

        if (count === 2) {
          dx = idx === 0 ? -19 : 19;
          dy = idx === 0 ? -4 : 6;
          scale = 0.78;
        } else if (count === 3) {
          const offsets = [
            [-21, -12],
            [21, -12],
            [0, 16],
          ];
          dx = offsets[idx][0];
          dy = offsets[idx][1];
          scale = 0.7;
        } else if (count >= 4) {
          const offsets = [
            [-20, -16],
            [20, -16],
            [-20, 16],
            [20, 16],
          ];
          dx = offsets[idx % 4][0];
          dy = offsets[idx % 4][1];
          scale = 0.64;
        }

        const zOrder = item.isHopping
          ? 40
          : item.isValid
            ? 30 + idx
            : item.isActiveColor
              ? 20 + idx
              : 10 + idx;

        result.push({
          color: item.color,
          tokenId: item.tokenId,
          cx: base.cx + dx,
          cy: base.cy + dy,
          scale,
          isValid: item.isValid,
          isActiveColor: item.isActiveColor,
          isFinished: item.isFinished,
          isHopping: item.isHopping,
          zOrder,
        });
      });
    }

    return result.sort((a, b) => a.zOrder - b.zOrder);
  }, [state.players, state.phase, state.validTokenIds, activePlayer, interactive, hopAnim]);

  const validClickableTokens = useMemo(
    () => positionedTokens.filter((t) => t.isValid),
    [positionedTokens],
  );

  return (
    <div
      className={`relative aspect-square w-full select-none rounded-[10px] sm:rounded-[14px] p-[4px] sm:p-[6px] bg-white border-[2px] border-[#0C2F66]/65 shadow-[0_14px_38px_rgba(0,0,0,0.52),0_0_0_2px_rgba(245,206,98,0.5)] ${
        shaking ? 'animate-board-shake' : ''
      }`}
      data-testid="ludo-board"
    >
      <div className="relative w-full h-full rounded-[6px] sm:rounded-[9px] overflow-hidden bg-white">
        <svg
          viewBox="0 0 1500 1500"
          className="w-full h-full block"
          role="img"
          aria-label="Ludo Plus game board"
        >
          <defs>
            <radialGradient id="pinDomeGloss" cx="35%" cy="28%" r="70%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.62" />
              <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.24" />
            </radialGradient>
            <filter id="pinDropShadow" x="-45%" y="-45%" width="190%" height="190%">
              <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#0B1B33" floodOpacity="0.42" />
            </filter>
          </defs>

          {/* Bright white base */}
          <rect x="0" y="0" width="1500" height="1500" fill="#FFFFFF" />

          {/* Corner Yards */}
          {TURN_ORDER.map((color) => {
            const origin = getYardOrigin(color);
            const meta = PLAYER_META[color];
            const player = playerMap.get(color);
            const isSeatActive = Boolean(player);
            const isCurrentTurn = isSeatActive && activePlayer?.color === color;
            const slots = YARD_SLOTS[color];

            return (
              <g key={color} opacity={isSeatActive ? 1 : 0.48}>
                <rect
                  x={origin.x}
                  y={origin.y}
                  width="600"
                  height="600"
                  fill={meta.primary}
                  stroke="#525C6E"
                  strokeWidth="3"
                />
                {/* Active glowing turn highlight inside yard */}
                {isCurrentTurn && (
                  <rect
                    x={origin.x + 12}
                    y={origin.y + 12}
                    width="576"
                    height="576"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="11"
                    opacity="0.72"
                  />
                )}
                {/* Crisp white inner yard box */}
                <rect
                  x={origin.x + 92}
                  y={origin.y + 92}
                  width="416"
                  height="416"
                  fill="#FFFFFF"
                  stroke={meta.dark}
                  strokeWidth="4"
                />
                {/* 4 solid vibrant circular home pads */}
                {slots.map((slot, idx) => {
                  const { cx, cy } = cellCenter(slot);
                  return (
                    <circle
                      key={idx}
                      cx={cx}
                      cy={cy}
                      r="55"
                      fill={meta.primary}
                      stroke={meta.dark}
                      strokeWidth="3"
                    />
                  );
                })}
              </g>
            );
          })}

          {/* 52 Outer Track Squares */}
          {OUTER_TRACK.map((pt, trackIdx) => {
            const owner = getStartOwner(trackIdx);
            const isStar = STAR_SAFE_INDICES.has(trackIdx);
            const power = state.mode === 'plus' ? getPowerTileAt(trackIdx) : null;
            const x = pt.x * CELL;
            const y = pt.y * CELL;
            const cx = x + 50;
            const cy = y + 50;

            let fill = '#FFFFFF';
            if (owner) {
              fill = PLAYER_META[owner].primary;
            } else if (power === 'boost') {
              fill = '#FFF3D1';
            } else if (power === 'reroll') {
              fill = '#E4F3FF';
            }

            return (
              <g key={trackIdx}>
                <rect
                  x={x}
                  y={y}
                  width={CELL}
                  height={CELL}
                  fill={fill}
                  stroke="#7D8696"
                  strokeWidth="3"
                />
                {/* Start Square crisp subtle ring / safe star */}
                {owner && (
                  <polygon
                    points={renderFivePointStar(cx, cy, 29, 12.5)}
                    fill="none"
                    stroke={owner === 'yellow' ? '#2A1D0D' : '#FFFFFF'}
                    strokeWidth="5"
                    strokeLinejoin="round"
                    opacity="0.88"
                  />
                )}
                {/* Classic crisp outlined Star safe square */}
                {isStar && (
                  <polygon
                    points={renderFivePointStar(cx, cy, 35, 14.5)}
                    fill="#FFFFFF"
                    stroke="#5B6475"
                    strokeWidth="5.5"
                    strokeLinejoin="round"
                  />
                )}
                {/* Ludo Plus Power Tile: Boost (+2) */}
                {power === 'boost' && (
                  <g>
                    <path
                      d={`M${cx - 18} ${cy - 4} L${cx} ${cy - 22} L${cx + 18} ${cy - 4}`}
                      fill="none"
                      stroke="#D07200"
                      strokeWidth="7.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <text
                      x={cx}
                      y={cy + 29}
                      textAnchor="middle"
                      fontSize="30"
                      fontWeight="800"
                      fill="#A95800"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                    >
                      +2
                    </text>
                  </g>
                )}
                {/* Ludo Plus Power Tile: Bonus Roll */}
                {power === 'reroll' && (
                  <g>
                    <path
                      d={`M${cx + 21} ${cy - 18} A 28 28 0 1 0 ${cx + 27} ${cy + 7}`}
                      fill="none"
                      stroke="#0F63AA"
                      strokeWidth="6"
                      strokeLinecap="round"
                    />
                    <polygon
                      points={`${cx + 30},${cy - 27} ${cx + 28},${cy - 8} ${cx + 11},${cy - 18}`}
                      fill="#0F63AA"
                    />
                    <text
                      x={cx}
                      y={cy + 7}
                      textAnchor="middle"
                      fontSize="22"
                      fontWeight="800"
                      fill="#0B4F8A"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                    >
                      1×
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Colored Home Stretch Columns */}
          {TURN_ORDER.map((color) =>
            HOME_STRETCH[color].map((pt, idx) => (
              <rect
                key={`${color}-hs-${idx}`}
                x={pt.x * CELL}
                y={pt.y * CELL}
                width={CELL}
                height={CELL}
                fill={PLAYER_META[color].primary}
                stroke="#7D8696"
                strokeWidth="3"
              />
            )),
          )}

          {/* Subtle colored arrows pointing into each home stretch */}
          <polygon points="34,724 34,776 76,750" fill={PLAYER_META.red.primary} />
          <polygon points="724,34 776,34 750,76" fill={PLAYER_META.green.primary} />
          <polygon points="1466,724 1466,776 1424,750" fill={PLAYER_META.yellow.primary} />
          <polygon points="724,1466 776,1466 750,1424" fill={PLAYER_META.blue.primary} />

          {/* Center 3x3 Bold Home Mosaic */}
          <g>
            <polygon points="600,600 750,750 600,900" fill={PLAYER_META.red.primary} stroke="#FFFFFF" strokeWidth="4" />
            <polygon points="600,600 900,600 750,750" fill={PLAYER_META.green.primary} stroke="#FFFFFF" strokeWidth="4" />
            <polygon points="900,600 900,900 750,750" fill={PLAYER_META.yellow.primary} stroke="#FFFFFF" strokeWidth="4" />
            <polygon points="600,900 900,900 750,750" fill={PLAYER_META.blue.primary} stroke="#FFFFFF" strokeWidth="4" />
          </g>

          {/* Outer hairline frame */}
          <rect x="1.5" y="1.5" width="1497" height="1497" fill="none" stroke="#525C6E" strokeWidth="3" />

          {/* Classic Glossy Teardrop / Map-Pin Ludo Tokens (Gotis) */}
          {positionedTokens.map((tok) => {
            const meta = PLAYER_META[tok.color];
            const s = tok.scale;

            return (
              <g
                key={`${tok.color}-${tok.tokenId}`}
                className={tok.isHopping ? 'animate-token-hop' : undefined}
              >
                {/* Pulsing golden selection ring on valid clickable tokens */}
                {tok.isValid && (
                  <circle
                    cx={tok.cx}
                    cy={tok.cy + 14 * s}
                    r={44 * s}
                    fill="rgba(255, 232, 102, 0.28)"
                    stroke="#FFCC00"
                    strokeWidth={8 * s}
                    className="animate-token-pulse"
                  />
                )}

                <g filter="url(#pinDropShadow)">
                  {/* Circular grounding base ring */}
                  <ellipse
                    cx={tok.cx}
                    cy={tok.cy + 20 * s}
                    rx={29 * s}
                    ry={14 * s}
                    fill="#FFFFFF"
                    stroke="#1C2738"
                    strokeWidth={3.2 * s}
                  />
                  <ellipse
                    cx={tok.cx}
                    cy={tok.cy + 19 * s}
                    rx={21 * s}
                    ry={9 * s}
                    fill={meta.primary}
                  />

                  {/* Inverted Teardrop / Map-Pin Pawn Body */}
                  <path
                    d={`M ${tok.cx} ${tok.cy + 21 * s}
                        C ${tok.cx - 10 * s} ${tok.cy + 6 * s},
                          ${tok.cx - 32 * s} ${tok.cy - 10 * s},
                          ${tok.cx - 32 * s} ${tok.cy - 28 * s}
                        A ${32 * s} ${32 * s} 0 1 1 ${tok.cx + 32 * s} ${tok.cy - 28 * s}
                        C ${tok.cx + 32 * s} ${tok.cy - 10 * s},
                          ${tok.cx + 10 * s} ${tok.cy + 6 * s},
                          ${tok.cx} ${tok.cy + 21 * s} Z`}
                    fill="#FFFFFF"
                    stroke="#1B2638"
                    strokeWidth={4 * s}
                    strokeLinejoin="round"
                  />

                  {/* Inner glossy colored dome */}
                  <circle
                    cx={tok.cx}
                    cy={tok.cy - 28 * s}
                    r={22.5 * s}
                    fill={meta.primary}
                    stroke={meta.dark}
                    strokeWidth={2.4 * s}
                  />
                  {/* Gloss overlay */}
                  <circle
                    cx={tok.cx}
                    cy={tok.cy - 28 * s}
                    r={22.5 * s}
                    fill="url(#pinDomeGloss)"
                  />
                  {/* Specular highlight dot */}
                  <ellipse
                    cx={tok.cx - 7 * s}
                    cy={tok.cy - 36 * s}
                    rx={6.5 * s}
                    ry={4 * s}
                    fill="#FFFFFF"
                    opacity="0.72"
                    transform={`rotate(-25 ${tok.cx - 7 * s} ${tok.cy - 36 * s})`}
                  />
                </g>
              </g>
            );
          })}
        </svg>

        {/* Accessible native button hit-targets layered over valid clickable tokens */}
        {validClickableTokens.map((tok) => {
          const meta = PLAYER_META[tok.color];
          const leftPct = (tok.cx / 1500) * 100;
          const topPct = ((tok.cy - 10 * tok.scale) / 1500) * 100;
          return (
            <button
              key={`hit-${tok.color}-${tok.tokenId}`}
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onTokenClick(tok.tokenId);
              }}
              aria-label={`Move ${meta.label} token ${tok.tokenId + 1}`}
              data-testid={`token-${tok.color}-${tok.tokenId}`}
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                transform: 'translate(-50%, -50%)',
              }}
              className="absolute w-[9.5%] h-[10.5%] min-w-[36px] min-h-[36px] rounded-full bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE484] hover:bg-white/15 active:scale-95 transition-transform"
            />
          );
        })}

        {/* Radial Particle Burst on Capture / Power Tile / Home */}
        {burst && (
          <div
            key={`burst-${burst.id}`}
            aria-hidden="true"
            className="pointer-events-none absolute"
            style={{
              left: `${((burst.point.x + 0.5) / 15) * 100}%`,
              top: `${((burst.point.y + 0.5) / 15) * 100}%`,
            }}
          >
            {BURST_ANGLES.map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const dist = 42;
              const bx = Math.round(Math.cos(rad) * dist);
              const by = Math.round(Math.sin(rad) * dist);
              return (
                <span
                  key={deg}
                  className="absolute w-2.5 h-2.5 rounded-full animate-burst-dot"
                  style={
                    {
                      backgroundColor: burst.color,
                      '--bx': `${bx}px`,
                      '--by': `${by}px`,
                    } as React.CSSProperties
                  }
                />
              );
            })}
          </div>
        )}

        {/* Brief Diegetic Floating Callout on Events */}
        {popup && (
          <div
            key={`popup-${popup.id}`}
            aria-hidden="true"
            className="pointer-events-none absolute z-30 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs sm:text-sm font-bold text-white shadow-[0_6px_18px_rgba(0,0,0,0.45)] border border-white/40 animate-float-pop"
            style={{
              left: `${Math.min(82, Math.max(18, ((popup.point.x + 0.5) / 15) * 100))}%`,
              top: `${Math.min(86, Math.max(10, ((popup.point.y + 0.5) / 15) * 100))}%`,
              backgroundColor: popup.color,
            }}
          >
            {popup.text}
          </div>
        )}
      </div>
    </div>
  );
}
