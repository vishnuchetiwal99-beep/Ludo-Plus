import {
  GridPoint,
  HOME_PROGRESS,
  HOME_STRETCH_START,
  LAST_OUTER_PROGRESS,
  PLAYER_META,
  PlayerColor,
  PowerTileKind,
  TOTAL_OUTER_SQUARES,
} from './types';

/**
 * Clockwise 52-square outer track on the standard 15x15 Ludo grid (0..14).
 * Index 1 = Red start (1,6), 14 = Green start (8,1), 27 = Yellow start (13,8), 40 = Blue start (6,13).
 */
export const OUTER_TRACK: GridPoint[] = [
  // 0..5: Left arm top row heading right
  { x: 0, y: 6 },
  { x: 1, y: 6 }, // 1: Red start
  { x: 2, y: 6 },
  { x: 3, y: 6 },
  { x: 4, y: 6 },
  { x: 5, y: 6 },
  // 6..11: Top arm left col heading up
  { x: 6, y: 5 },
  { x: 6, y: 4 },
  { x: 6, y: 3 },
  { x: 6, y: 2 }, // 9: Star (safe)
  { x: 6, y: 1 },
  { x: 6, y: 0 },
  // 12: Top center turn
  { x: 7, y: 0 },
  // 13..18: Top arm right col heading down
  { x: 8, y: 0 },
  { x: 8, y: 1 }, // 14: Green start
  { x: 8, y: 2 },
  { x: 8, y: 3 },
  { x: 8, y: 4 },
  { x: 8, y: 5 },
  // 19..24: Right arm top row heading right
  { x: 9, y: 6 },
  { x: 10, y: 6 },
  { x: 11, y: 6 },
  { x: 12, y: 6 }, // 22: Star (safe)
  { x: 13, y: 6 },
  { x: 14, y: 6 },
  // 25: Right center turn
  { x: 14, y: 7 },
  // 26..31: Right arm bottom row heading left
  { x: 14, y: 8 },
  { x: 13, y: 8 }, // 27: Yellow start
  { x: 12, y: 8 },
  { x: 11, y: 8 },
  { x: 10, y: 8 },
  { x: 9, y: 8 },
  // 32..37: Bottom arm right col heading down
  { x: 8, y: 9 },
  { x: 8, y: 10 },
  { x: 8, y: 11 },
  { x: 8, y: 12 }, // 35: Star (safe)
  { x: 8, y: 13 },
  { x: 8, y: 14 },
  // 38: Bottom center turn
  { x: 7, y: 14 },
  // 39..44: Bottom arm left col heading up
  { x: 6, y: 14 },
  { x: 6, y: 13 }, // 40: Blue start
  { x: 6, y: 12 },
  { x: 6, y: 11 },
  { x: 6, y: 10 },
  { x: 6, y: 9 },
  // 45..50: Left arm bottom row heading left
  { x: 5, y: 8 },
  { x: 4, y: 8 },
  { x: 3, y: 8 },
  { x: 2, y: 8 }, // 48: Star (safe)
  { x: 1, y: 8 },
  { x: 0, y: 8 },
  // 51: Left center turn
  { x: 0, y: 7 },
];

export const HOME_STRETCH: Record<PlayerColor, GridPoint[]> = {
  red: [
    { x: 1, y: 7 },
    { x: 2, y: 7 },
    { x: 3, y: 7 },
    { x: 4, y: 7 },
    { x: 5, y: 7 },
  ],
  green: [
    { x: 7, y: 1 },
    { x: 7, y: 2 },
    { x: 7, y: 3 },
    { x: 7, y: 4 },
    { x: 7, y: 5 },
  ],
  yellow: [
    { x: 13, y: 7 },
    { x: 12, y: 7 },
    { x: 11, y: 7 },
    { x: 10, y: 7 },
    { x: 9, y: 7 },
  ],
  blue: [
    { x: 7, y: 13 },
    { x: 7, y: 12 },
    { x: 7, y: 11 },
    { x: 7, y: 10 },
    { x: 7, y: 9 },
  ],
};

/**
 * Home yard slot coordinates in universal cell space where rendered center = (pt.x + 0.5, pt.y + 0.5).
 * Yards span 6x6 squares: Red (0..6,0..6) center 3.0,3.0; Green center 12.0,3.0; Yellow 12.0,12.0; Blue 3.0,12.0.
 */
export const YARD_SLOTS: Record<PlayerColor, GridPoint[]> = {
  red: [
    { x: 1.55, y: 1.55 },
    { x: 3.45, y: 1.55 },
    { x: 1.55, y: 3.45 },
    { x: 3.45, y: 3.45 },
  ],
  green: [
    { x: 10.55, y: 1.55 },
    { x: 12.45, y: 1.55 },
    { x: 10.55, y: 3.45 },
    { x: 12.45, y: 3.45 },
  ],
  yellow: [
    { x: 10.55, y: 10.55 },
    { x: 12.45, y: 10.55 },
    { x: 10.55, y: 12.45 },
    { x: 12.45, y: 12.45 },
  ],
  blue: [
    { x: 1.55, y: 10.55 },
    { x: 3.45, y: 10.55 },
    { x: 1.55, y: 12.45 },
    { x: 3.45, y: 12.45 },
  ],
};

/** Finished token resting spots inside each colored home triangle (center 7.5, 7.5 in SVG units). */
export const HOME_FINISH_SLOTS: Record<PlayerColor, GridPoint[]> = {
  red: [
    { x: 5.82, y: 6.45 },
    { x: 5.82, y: 7.55 },
    { x: 6.22, y: 6.72 },
    { x: 6.22, y: 7.28 },
  ],
  green: [
    { x: 6.45, y: 5.82 },
    { x: 7.55, y: 5.82 },
    { x: 6.72, y: 6.22 },
    { x: 7.28, y: 6.22 },
  ],
  yellow: [
    { x: 8.18, y: 6.45 },
    { x: 8.18, y: 7.55 },
    { x: 7.78, y: 6.72 },
    { x: 7.78, y: 7.28 },
  ],
  blue: [
    { x: 6.45, y: 8.18 },
    { x: 7.55, y: 8.18 },
    { x: 6.72, y: 7.78 },
    { x: 7.28, y: 7.78 },
  ],
};

export const STAR_SAFE_INDICES: ReadonlySet<number> = new Set([9, 22, 35, 48]);

export const START_INDICES: ReadonlySet<number> = new Set([1, 14, 27, 40]);

export const SAFE_TRACK_INDICES: ReadonlySet<number> = new Set([
  1, 9, 14, 22, 27, 35, 40, 48,
]);

/**
 * Ludo Plus power tiles placed symmetrically on non-safe, non-entry outer squares:
 * - Inner corner bends (6, 19, 32, 45): Boost (+2 steps forward)
 * - Outer turn corners (11, 24, 37, 50): Bonus Roll (roll again)
 */
export const POWER_TILES: ReadonlyMap<number, PowerTileKind> = new Map([
  [6, 'boost'],
  [19, 'boost'],
  [32, 'boost'],
  [45, 'boost'],
  [11, 'reroll'],
  [24, 'reroll'],
  [37, 'reroll'],
  [50, 'reroll'],
]);

export function isSafeTrackIndex(trackIndex: number): boolean {
  return SAFE_TRACK_INDICES.has(trackIndex);
}

export function getPowerTileAt(trackIndex: number): PowerTileKind | null {
  return POWER_TILES.get(trackIndex) ?? null;
}

export function getTrackIndexForProgress(
  color: PlayerColor,
  progress: number,
): number | null {
  if (progress < 0 || progress > LAST_OUTER_PROGRESS) {
    return null;
  }
  return (PLAYER_META[color].startTrackIndex + progress) % TOTAL_OUTER_SQUARES;
}

export function getGridPointForProgress(
  color: PlayerColor,
  progress: number,
  tokenId: number,
): GridPoint {
  if (progress < 0) {
    return YARD_SLOTS[color][tokenId];
  }
  if (progress <= LAST_OUTER_PROGRESS) {
    const idx = getTrackIndexForProgress(color, progress)!;
    return OUTER_TRACK[idx];
  }
  if (progress < HOME_PROGRESS) {
    return HOME_STRETCH[color][progress - HOME_STRETCH_START];
  }
  return HOME_FINISH_SLOTS[color][tokenId];
}

export function buildHopPath(
  color: PlayerColor,
  fromProgress: number,
  toProgress: number,
  tokenId: number,
): GridPoint[] {
  if (fromProgress < 0 && toProgress >= 0) {
    const path: GridPoint[] = [getGridPointForProgress(color, 0, tokenId)];
    for (let p = 1; p <= toProgress; p++) {
      path.push(getGridPointForProgress(color, p, tokenId));
    }
    return path;
  }
  const path: GridPoint[] = [];
  for (let p = fromProgress + 1; p <= toProgress; p++) {
    path.push(getGridPointForProgress(color, p, tokenId));
  }
  return path;
}

export function getStartOwner(trackIndex: number): PlayerColor | null {
  if (trackIndex === 1) return 'red';
  if (trackIndex === 14) return 'green';
  if (trackIndex === 27) return 'yellow';
  if (trackIndex === 40) return 'blue';
  return null;
}
