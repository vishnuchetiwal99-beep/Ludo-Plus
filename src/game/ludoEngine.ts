import {
  buildHopPath,
  getPowerTileAt,
  getTrackIndexForProgress,
  isSafeTrackIndex,
} from './boardGeometry';
import {
  BOOST_STEPS,
  GameState,
  HOME_PROGRESS,
  LAST_OUTER_PROGRESS,
  MatchConfig,
  MoveEventSummary,
  PLAYER_META,
  PlayerColor,
  PlayerState,
  SeatType,
  TOKENS_PER_PLAYER,
  TOTAL_OUTER_SQUARES,
  TURN_ORDER,
} from './types';

export const DEFAULT_CONFIG: MatchConfig = {
  mode: 'plus',
  seats: {
    red: 'human',
    green: 'bot',
    yellow: 'bot',
    blue: 'bot',
  },
  names: {
    red: 'You',
    green: 'Arjun Bot',
    yellow: 'Meera Bot',
    blue: 'Kabir Bot',
  },
};

export function formatTurnPrompt(name: string): string {
  return name.toLowerCase() === 'you'
    ? 'Your turn — Roll the dice'
    : `${name}'s turn — Roll the dice`;
}

export function createInitialState(config: MatchConfig = DEFAULT_CONFIG): GameState {
  const activeColors = TURN_ORDER.filter((c) => config.seats[c] !== 'off');
  const chosenColors: PlayerColor[] =
    activeColors.length >= 2 ? activeColors : ['red', 'yellow'];

  const players: PlayerState[] = chosenColors.map((color) => ({
    color,
    name: config.names[color]?.trim() || PLAYER_META[color].defaultName,
    isBot: config.seats[color] === 'bot',
    tokens: Array.from({ length: TOKENS_PER_PLAYER }, (_, id) => ({
      id,
      color,
      progress: -1,
    })),
    finishedRank: null,
    captures: 0,
    sixesRolled: 0,
    boostsHit: 0,
  }));

  const first = players[0];
  return {
    mode: config.mode,
    players,
    activePlayerIndex: 0,
    phase: 'roll',
    diceValue: null,
    consecutiveSixes: 0,
    validTokenIds: [],
    rankings: [],
    turnNumber: 1,
    lastMessage: formatTurnPrompt(first.name),
    lastEvent: null,
    winner: null,
  };
}

export function getActivePlayer(state: GameState): PlayerState {
  return state.players[state.activePlayerIndex];
}

export function cloneGameState(state: GameState): GameState {
  return {
    ...state,
    players: state.players.map((p) => ({
      ...p,
      tokens: p.tokens.map((t) => ({ ...t })),
    })),
    validTokenIds: [...state.validTokenIds],
    rankings: [...state.rankings],
  };
}

export function getValidTokenIdsForRoll(
  player: PlayerState,
  diceValue: number,
): number[] {
  const valid: number[] = [];
  for (const token of player.tokens) {
    if (token.progress === HOME_PROGRESS) {
      continue;
    }
    if (token.progress === -1) {
      if (diceValue === 6) {
        valid.push(token.id);
      }
      continue;
    }
    if (token.progress + diceValue <= HOME_PROGRESS) {
      valid.push(token.id);
    }
  }
  return valid;
}

export function findNextActivePlayerIndex(
  players: PlayerState[],
  currentIndex: number,
): number {
  const total = players.length;
  for (let offset = 1; offset <= total; offset++) {
    const idx = (currentIndex + offset) % total;
    if (players[idx].finishedRank === null) {
      return idx;
    }
  }
  return currentIndex;
}

export function rollDice(state: GameState, forcedValue?: number): GameState {
  if (state.phase !== 'roll' || state.winner !== null) {
    return state;
  }

  const next = cloneGameState(state);
  const player = next.players[next.activePlayerIndex];
  const value =
    forcedValue !== undefined
      ? Math.max(1, Math.min(6, Math.round(forcedValue)))
      : Math.floor(Math.random() * 6) + 1;

  next.diceValue = value;

  if (value === 6) {
    player.sixesRolled += 1;
    next.consecutiveSixes += 1;
  } else {
    next.consecutiveSixes = 0;
  }

  // Classic triple-6 rule: rolling three consecutive sixes forfeits the turn
  if (next.consecutiveSixes >= 3) {
    const msg = `${player.name} rolled three 6s — Turn skipped`;
    next.consecutiveSixes = 0;
    next.validTokenIds = [];
    next.lastMessage = msg;
    next.lastEvent = {
      type: 'tripleSix',
      color: player.color,
      bonusTurn: false,
      hopPath: [],
      message: msg,
    };
    advanceTurnInPlace(next);
    return next;
  }

  const valid = getValidTokenIdsForRoll(player, value);
  next.validTokenIds = valid;

  if (valid.length === 0) {
    const msg = `${player.name} rolled ${value} — No legal move`;
    next.lastMessage = msg;
    next.lastEvent = {
      type: 'skip',
      color: player.color,
      bonusTurn: value === 6,
      hopPath: [],
      message: msg,
    };
    if (value === 6) {
      next.phase = 'roll';
      next.lastMessage = `${player.name} rolled 6 — Roll again`;
    } else {
      advanceTurnInPlace(next);
    }
    return next;
  }

  next.phase = 'move';
  next.lastMessage = `${player.name} rolled ${value} — Choose a token`;
  next.lastEvent = null;
  return next;
}

function advanceTurnInPlace(next: GameState): void {
  const nextIndex = findNextActivePlayerIndex(next.players, next.activePlayerIndex);
  next.activePlayerIndex = nextIndex;
  next.phase = 'roll';
  next.diceValue = null;
  next.validTokenIds = [];
  next.consecutiveSixes = 0;
  next.turnNumber += 1;
  const nextPlayer = next.players[nextIndex];
  if (!next.lastEvent) {
    next.lastMessage = formatTurnPrompt(nextPlayer.name);
  }
}

export function advanceTurnMessage(state: GameState): GameState {
  if (state.winner !== null || state.phase !== 'roll') {
    return state;
  }
  const active = getActivePlayer(state);
  return {
    ...state,
    lastMessage: formatTurnPrompt(active.name),
  };
}

export function applyTokenMove(state: GameState, tokenId: number): GameState {
  if (
    state.phase !== 'move' ||
    state.diceValue === null ||
    !state.validTokenIds.includes(tokenId) ||
    state.winner !== null
  ) {
    return state;
  }

  const next = cloneGameState(state);
  const player = next.players[next.activePlayerIndex];
  const token = player.tokens.find((t) => t.id === tokenId);
  if (!token) {
    return state;
  }

  const roll = state.diceValue;
  const fromProgress = token.progress;
  let toProgress = fromProgress === -1 ? 0 : fromProgress + roll;
  let bonusTurn = roll === 6;
  let eventType: MoveEventSummary['type'] = fromProgress === -1 ? 'yard' : 'move';
  let powerTile: MoveEventSummary['powerTile'];
  let captured: MoveEventSummary['captured'];

  // Apply Ludo Plus power tiles if landing on outer track in Plus mode
  if (next.mode === 'plus' && toProgress >= 0 && toProgress <= LAST_OUTER_PROGRESS) {
    const landedTrackIdx = getTrackIndexForProgress(player.color, toProgress);
    if (landedTrackIdx !== null) {
      const tile = getPowerTileAt(landedTrackIdx);
      if (tile === 'boost') {
        powerTile = 'boost';
        player.boostsHit += 1;
        toProgress = Math.min(LAST_OUTER_PROGRESS, toProgress + BOOST_STEPS);
        eventType = 'boost';
      } else if (tile === 'reroll') {
        powerTile = 'reroll';
        bonusTurn = true;
        eventType = 'reroll';
      }
    }
  }

  const hopPath = buildHopPath(player.color, fromProgress, toProgress, token.id);
  token.progress = toProgress;

  // Capture check on non-safe outer track squares
  if (toProgress >= 0 && toProgress <= LAST_OUTER_PROGRESS) {
    const finalTrackIdx = getTrackIndexForProgress(player.color, toProgress);
    if (finalTrackIdx !== null && !isSafeTrackIndex(finalTrackIdx)) {
      for (const opp of next.players) {
        if (opp.color === player.color) continue;
        for (const oppToken of opp.tokens) {
          const oppIdx = getTrackIndexForProgress(opp.color, oppToken.progress);
          if (oppIdx === finalTrackIdx) {
            oppToken.progress = -1;
            player.captures += 1;
            bonusTurn = true;
            eventType = 'capture';
            captured = {
              color: opp.color,
              tokenId: oppToken.id,
              atTrackIndex: finalTrackIdx,
            };
          }
        }
      }
    }
  }

  // Reached Home!
  if (toProgress === HOME_PROGRESS) {
    bonusTurn = true;
    eventType = 'home';
    const allHome = player.tokens.every((t) => t.progress === HOME_PROGRESS);
    if (allHome && player.finishedRank === null) {
      const rank = next.rankings.length + 1;
      player.finishedRank = rank;
      next.rankings.push(player.color);
      bonusTurn = false;
    }
  }

  // Build crisp human-readable message
  let message = `${player.name} moved a token`;
  if (eventType === 'yard') {
    message = `${player.name} brought a token out · Bonus roll`;
  } else if (eventType === 'capture' && captured) {
    const oppName =
      next.players.find((p) => p.color === captured!.color)?.name ??
      PLAYER_META[captured.color].label;
    message = `${player.name} captured ${oppName} · Bonus roll`;
  } else if (eventType === 'home') {
    message =
      player.finishedRank !== null
        ? `${player.name} finished in #${player.finishedRank}!`
        : `${player.name} reached Home · Bonus roll`;
  } else if (eventType === 'boost') {
    message = `${player.name} hit Boost (+2)`;
  } else if (eventType === 'reroll') {
    message = `${player.name} hit Bonus Roll`;
  } else if (bonusTurn) {
    message = `${player.name} gets a bonus roll`;
  }

  next.lastEvent = {
    type: eventType,
    color: player.color,
    tokenId: token.id,
    captured,
    bonusTurn,
    powerTile,
    hopPath,
    message,
  };
  next.lastMessage = message;

  // Check if game is decided (first player to finish wins the match; auto-rank remaining players)
  if (next.rankings.length >= 1) {
    const unfinished = next.players
      .filter((p) => p.finishedRank === null)
      .sort((a, b) => {
        const sumA = a.tokens.reduce((acc, t) => acc + Math.max(0, t.progress), 0);
        const sumB = b.tokens.reduce((acc, t) => acc + Math.max(0, t.progress), 0);
        return sumB - sumA;
      });
    for (const p of unfinished) {
      const rank = next.rankings.length + 1;
      p.finishedRank = rank;
      next.rankings.push(p.color);
    }
    next.winner = next.rankings[0];
    next.phase = 'finished';
    next.validTokenIds = [];
    next.diceValue = null;
    const champ = next.players.find((p) => p.color === next.winner);
    next.lastMessage = `${champ?.name ?? 'Winner'} wins the match!`;
    return next;
  }

  if (bonusTurn) {
    next.phase = 'roll';
    next.diceValue = null;
    next.validTokenIds = [];
  } else {
    advanceTurnInPlace(next);
  }

  return next;
}

/**
 * Computes danger score for a track position: how many opponent tokens sit 1..6 steps behind it.
 */
function countThreateningOpponents(
  state: GameState,
  color: PlayerColor,
  trackIdx: number,
): number {
  if (isSafeTrackIndex(trackIdx)) {
    return 0;
  }
  let threats = 0;
  for (const opp of state.players) {
    if (opp.color === color) continue;
    for (const tok of opp.tokens) {
      const oppIdx = getTrackIndexForProgress(opp.color, tok.progress);
      if (oppIdx === null) continue;
      const dist = (trackIdx - oppIdx + TOTAL_OUTER_SQUARES) % TOTAL_OUTER_SQUARES;
      if (dist >= 1 && dist <= 6) {
        threats += 1;
      }
    }
  }
  return threats;
}

/**
 * Smart heuristic bot policy: prioritizes finishing, capturing, escaping danger,
 * using Ludo Plus power tiles, leaving the yard on a 6, and advancing home stretch.
 */
export function chooseBotTokenId(state: GameState): number | null {
  if (state.validTokenIds.length === 0 || state.diceValue === null) {
    return null;
  }
  if (state.validTokenIds.length === 1) {
    return state.validTokenIds[0];
  }

  const player = getActivePlayer(state);
  const roll = state.diceValue;
  let bestId = state.validTokenIds[0];
  let bestScore = -Infinity;

  for (const tokenId of state.validTokenIds) {
    const token = player.tokens.find((t) => t.id === tokenId);
    if (!token) continue;

    let score = 0;
    const fromP = token.progress;
    let toP = fromP === -1 ? 0 : fromP + roll;

    // Exiting yard on 6 is strong when few tokens are active
    if (fromP === -1) {
      const activeCount = player.tokens.filter(
        (t) => t.progress >= 0 && t.progress < HOME_PROGRESS,
      ).length;
      score += activeCount === 0 ? 180 : 95;
    }

    // Plus mode power tile evaluation
    if (state.mode === 'plus' && toP >= 0 && toP <= LAST_OUTER_PROGRESS) {
      const landed = getTrackIndexForProgress(player.color, toP);
      if (landed !== null) {
        const tile = getPowerTileAt(landed);
        if (tile === 'boost') {
          score += 48;
          toP = Math.min(LAST_OUTER_PROGRESS, toP + BOOST_STEPS);
        } else if (tile === 'reroll') {
          score += 56;
        }
      }
    }

    // Reaching Home is top priority
    if (toP === HOME_PROGRESS) {
      score += 240;
    }

    // Entering home column is very safe
    if (fromP <= LAST_OUTER_PROGRESS && toP > LAST_OUTER_PROGRESS) {
      score += 110;
    }

    if (toP >= 0 && toP <= LAST_OUTER_PROGRESS) {
      const targetIdx = getTrackIndexForProgress(player.color, toP)!;

      // Capture opportunity
      if (!isSafeTrackIndex(targetIdx)) {
        for (const opp of state.players) {
          if (opp.color === player.color) continue;
          for (const oppTok of opp.tokens) {
            const oppIdx = getTrackIndexForProgress(opp.color, oppTok.progress);
            if (oppIdx === targetIdx) {
              score += 165 + Math.max(0, oppTok.progress) * 1.2;
            }
          }
        }
      }

      // Safe square bonus
      if (isSafeTrackIndex(targetIdx)) {
        score += 42;
      }

      // Avoid moving into danger
      const targetThreats = countThreateningOpponents(state, player.color, targetIdx);
      score -= targetThreats * 26;
    }

    // Reward moving out of danger
    if (fromP >= 0 && fromP <= LAST_OUTER_PROGRESS) {
      const currentIdx = getTrackIndexForProgress(player.color, fromP)!;
      const currentThreats = countThreateningOpponents(state, player.color, currentIdx);
      score += currentThreats * 32;
    }

    // Gentle forward progress bias
    score += Math.max(0, toP) * 0.9;

    if (score > bestScore) {
      bestScore = score;
      bestId = tokenId;
    }
  }

  return bestId;
}

export function applyPresetSeatMode(
  preset: '2p-bots' | '4p-bots' | '2p-local' | '4p-local',
): Record<PlayerColor, SeatType> {
  if (preset === '2p-bots') {
    return { red: 'human', green: 'off', yellow: 'bot', blue: 'off' };
  }
  if (preset === '2p-local') {
    return { red: 'human', green: 'off', yellow: 'human', blue: 'off' };
  }
  if (preset === '4p-local') {
    return { red: 'human', green: 'human', yellow: 'human', blue: 'human' };
  }
  return { red: 'human', green: 'bot', yellow: 'bot', blue: 'bot' };
}

export function getPlayerCompletionCount(player: PlayerState): number {
  return player.tokens.filter((t) => t.progress === HOME_PROGRESS).length;
}
