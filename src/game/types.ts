export type PlayerColor = 'red' | 'green' | 'yellow' | 'blue';

export type GameMode = 'plus' | 'classic';

export type SeatType = 'human' | 'bot' | 'off';

export type TurnPhase = 'roll' | 'move' | 'finished';

export type ScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type PowerTileKind = 'boost' | 'reroll';

export interface GridPoint {
  x: number;
  y: number;
}

export interface TokenState {
  id: number; // 0..3
  color: PlayerColor;
  /**
   * -1 = inside home yard
   * 0..50 = outer track steps from this player's start square
   * 51..55 = home stretch column (5 colored squares)
   * 56 = reached center home triangle (finished)
   */
  progress: number;
}

export interface PlayerState {
  color: PlayerColor;
  name: string;
  isBot: boolean;
  tokens: TokenState[];
  finishedRank: number | null; // 1..4 once all 4 tokens reach progress 56
  captures: number;
  sixesRolled: number;
  boostsHit: number;
}

export interface MatchConfig {
  mode: GameMode;
  seats: Record<PlayerColor, SeatType>;
  names: Record<PlayerColor, string>;
}

export interface GameState {
  mode: GameMode;
  players: PlayerState[];
  activePlayerIndex: number;
  phase: TurnPhase;
  diceValue: number | null;
  consecutiveSixes: number;
  validTokenIds: number[];
  rankings: PlayerColor[];
  turnNumber: number;
  lastMessage: string;
  lastEvent: MoveEventSummary | null;
  winner: PlayerColor | null;
}

export interface MoveEventSummary {
  type: 'yard' | 'move' | 'capture' | 'home' | 'boost' | 'reroll' | 'tripleSix' | 'skip';
  color: PlayerColor;
  tokenId?: number;
  captured?: { color: PlayerColor; tokenId: number; atTrackIndex: number };
  bonusTurn: boolean;
  powerTile?: PowerTileKind;
  hopPath: GridPoint[];
  message: string;
}

export interface PlayerMeta {
  color: PlayerColor;
  label: string;
  defaultName: string;
  primary: string;
  dark: string;
  light: string;
  tint: string;
  border: string;
  textOnPrimary: string;
  symbol: string;
  startTrackIndex: number;
  homeEntryTrackIndex: number;
}

export interface PersistedStats {
  matchesPlayed: number;
  winsByColor: Record<PlayerColor, number>;
  humanWins: number;
  totalCaptures: number;
}

export const TURN_ORDER: PlayerColor[] = ['red', 'green', 'yellow', 'blue'];

export const PLAYER_META: Record<PlayerColor, PlayerMeta> = {
  red: {
    color: 'red',
    label: 'Red',
    defaultName: 'Red',
    primary: '#E5262B',
    dark: '#9E1216',
    light: '#FF9A9C',
    tint: '#FDE8E8',
    border: '#B8191D',
    textOnPrimary: '#FFFFFF',
    symbol: '♦',
    startTrackIndex: 1,
    homeEntryTrackIndex: 51,
  },
  green: {
    color: 'green',
    label: 'Green',
    defaultName: 'Green',
    primary: '#119E43',
    dark: '#0A672B',
    light: '#89E0A7',
    tint: '#E5F7EC',
    border: '#0E7C35',
    textOnPrimary: '#FFFFFF',
    symbol: '▲',
    startTrackIndex: 14,
    homeEntryTrackIndex: 12,
  },
  yellow: {
    color: 'yellow',
    label: 'Yellow',
    defaultName: 'Yellow',
    primary: '#F5CB18',
    dark: '#B28D00',
    light: '#FDE98B',
    tint: '#FEF9DF',
    border: '#C99F02',
    textOnPrimary: '#1F180D',
    symbol: '●',
    startTrackIndex: 27,
    homeEntryTrackIndex: 25,
  },
  blue: {
    color: 'blue',
    label: 'Blue',
    defaultName: 'Blue',
    primary: '#1880D2',
    dark: '#0E5088',
    light: '#8AC5F5',
    tint: '#E5F2FD',
    border: '#1264A6',
    textOnPrimary: '#FFFFFF',
    symbol: '■',
    startTrackIndex: 40,
    homeEntryTrackIndex: 38,
  },
};

export const HOME_PROGRESS = 56;
export const LAST_OUTER_PROGRESS = 50;
export const HOME_STRETCH_START = 51;
export const TOTAL_OUTER_SQUARES = 52;
export const TOKENS_PER_PLAYER = 4;
export const BOOST_STEPS = 2;
