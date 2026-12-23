import { DEFAULT_CONFIG } from './ludoEngine';
import { MatchConfig, PersistedStats, PlayerColor } from './types';

const STATS_KEY = 'ludo_plus_stats_v1';
const CONFIG_KEY = 'ludo_plus_config_v1';
const MUTE_KEY = 'ludo_plus_muted_v1';

const EMPTY_STATS: PersistedStats = {
  matchesPlayed: 0,
  winsByColor: { red: 0, green: 0, yellow: 0, blue: 0 },
  humanWins: 0,
  totalCaptures: 0,
};

export function loadStats(): PersistedStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { ...EMPTY_STATS, winsByColor: { ...EMPTY_STATS.winsByColor } };
    const parsed = JSON.parse(raw) as Partial<PersistedStats>;
    return {
      matchesPlayed: Number(parsed.matchesPlayed) || 0,
      winsByColor: {
        red: Number(parsed.winsByColor?.red) || 0,
        green: Number(parsed.winsByColor?.green) || 0,
        yellow: Number(parsed.winsByColor?.yellow) || 0,
        blue: Number(parsed.winsByColor?.blue) || 0,
      },
      humanWins: Number(parsed.humanWins) || 0,
      totalCaptures: Number(parsed.totalCaptures) || 0,
    };
  } catch {
    return { ...EMPTY_STATS, winsByColor: { ...EMPTY_STATS.winsByColor } };
  }
}

export function recordMatchResult(
  winnerColor: PlayerColor,
  winnerIsHuman: boolean,
  totalCaptures: number,
): PersistedStats {
  const stats = loadStats();
  stats.matchesPlayed += 1;
  stats.winsByColor[winnerColor] = (stats.winsByColor[winnerColor] || 0) + 1;
  if (winnerIsHuman) {
    stats.humanWins += 1;
  }
  stats.totalCaptures += totalCaptures;
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
  return stats;
}

export function loadConfig(): MatchConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<MatchConfig>;
    return {
      mode: parsed.mode === 'classic' ? 'classic' : 'plus',
      seats: {
        red: parsed.seats?.red ?? DEFAULT_CONFIG.seats.red,
        green: parsed.seats?.green ?? DEFAULT_CONFIG.seats.green,
        yellow: parsed.seats?.yellow ?? DEFAULT_CONFIG.seats.yellow,
        blue: parsed.seats?.blue ?? DEFAULT_CONFIG.seats.blue,
      },
      names: {
        red: parsed.names?.red ?? DEFAULT_CONFIG.names.red,
        green: parsed.names?.green ?? DEFAULT_CONFIG.names.green,
        yellow: parsed.names?.yellow ?? DEFAULT_CONFIG.names.yellow,
        blue: parsed.names?.blue ?? DEFAULT_CONFIG.names.blue,
      },
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveConfig(config: MatchConfig): void {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

export function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore
  }
}
