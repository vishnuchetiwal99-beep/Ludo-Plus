import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OUTER_TRACK,
  HOME_STRETCH,
  SAFE_TRACK_INDICES,
  POWER_TILES,
  getTrackIndexForProgress,
  isSafeTrackIndex,
} from './boardGeometry';
import {
  applyTokenMove,
  chooseBotTokenId,
  createInitialState,
  DEFAULT_CONFIG,
  rollDice,
} from './ludoEngine';
import { HOME_PROGRESS, PLAYER_META, TURN_ORDER } from './types';

test('outer track has 52 unique squares strictly inside 15x15 bounds', () => {
  assert.equal(OUTER_TRACK.length, 52);
  const seen = new Set<string>();
  for (const pt of OUTER_TRACK) {
    assert.ok(pt.x >= 0 && pt.x <= 14, `x out of range: ${pt.x}`);
    assert.ok(pt.y >= 0 && pt.y <= 14, `y out of range: ${pt.y}`);
    const key = `${pt.x},${pt.y}`;
    assert.equal(seen.has(key), false, `duplicate track square ${key}`);
    seen.add(key);
  }
});

test('home stretch paths have 5 squares each and do not overlap outer track', () => {
  const outerSet = new Set(OUTER_TRACK.map((p) => `${p.x},${p.y}`));
  for (const color of TURN_ORDER) {
    assert.equal(HOME_STRETCH[color].length, 5);
    for (const pt of HOME_STRETCH[color]) {
      assert.equal(outerSet.has(`${pt.x},${pt.y}`), false);
    }
  }
});

test('power tiles never collide with safe squares or home entries', () => {
  const entries = new Set(TURN_ORDER.map((c) => PLAYER_META[c].homeEntryTrackIndex));
  for (const idx of POWER_TILES.keys()) {
    assert.equal(SAFE_TRACK_INDICES.has(idx), false, `power tile on safe idx ${idx}`);
    assert.equal(entries.has(idx), false, `power tile on home entry ${idx}`);
  }
  assert.equal(POWER_TILES.size, 8);
});

test('player must roll 6 to leave yard', () => {
  let state = createInitialState(DEFAULT_CONFIG);
  state = rollDice(state, 4);
  assert.equal(state.phase, 'roll');
  assert.equal(state.activePlayerIndex, 1); // advanced to Green

  state = createInitialState(DEFAULT_CONFIG);
  state = rollDice(state, 6);
  assert.equal(state.phase, 'move');
  assert.deepEqual(state.validTokenIds, [0, 1, 2, 3]);

  state = applyTokenMove(state, 0);
  assert.equal(state.players[0].tokens[0].progress, 0);
  // Bonus turn after rolling 6
  assert.equal(state.activePlayerIndex, 0);
  assert.equal(state.phase, 'roll');
});

test('triple six forfeits the turn', () => {
  let state = createInitialState(DEFAULT_CONFIG);
  state = rollDice(state, 6);
  state = applyTokenMove(state, 0);
  state = rollDice(state, 6);
  state = applyTokenMove(state, 1);
  state = rollDice(state, 6);

  assert.equal(state.lastEvent?.type, 'tripleSix');
  assert.equal(state.activePlayerIndex, 1); // forfeited to Green
  assert.equal(state.consecutiveSixes, 0);
});

test('capture sends opponent back to yard and grants bonus turn', () => {
  let state = createInitialState({ ...DEFAULT_CONFIG, mode: 'classic' });
  // Red token 0 at progress 3 (track index 4)
  state.players[0].tokens[0].progress = 1; // track index 2
  // Green token 0 placed at track index 5 (non-safe): progress from Green start 14 -> (5 - 14 + 52) % 52 = 43
  state.players[1].tokens[0].progress = 43;
  assert.equal(getTrackIndexForProgress('green', 43), 5);
  assert.equal(isSafeTrackIndex(5), false);

  state = rollDice(state, 3);
  state = applyTokenMove(state, 0);

  assert.equal(state.players[0].tokens[0].progress, 4);
  assert.equal(state.players[1].tokens[0].progress, -1); // sent home
  assert.equal(state.players[0].captures, 1);
  assert.equal(state.activePlayerIndex, 0); // bonus turn
  assert.equal(state.lastEvent?.type, 'capture');
});

test('safe squares protect opponent tokens from capture', () => {
  let state = createInitialState({ ...DEFAULT_CONFIG, mode: 'classic' });
  // Safe star square 9: Red progress 8, Green progress 47
  state.players[0].tokens[0].progress = 5;
  state.players[1].tokens[0].progress = 47;
  assert.equal(getTrackIndexForProgress('green', 47), 9);
  assert.equal(isSafeTrackIndex(9), true);

  state = rollDice(state, 3);
  state = applyTokenMove(state, 0);

  assert.equal(state.players[0].tokens[0].progress, 8);
  assert.equal(state.players[1].tokens[0].progress, 47); // protected!
  assert.equal(state.players[0].captures, 0);
  assert.equal(state.activePlayerIndex, 1);
});

test('Plus mode boost tile leaps +2 steps forward', () => {
  let state = createInitialState({ ...DEFAULT_CONFIG, mode: 'plus' });
  // Red progress 5 is track index 6 (boost +2)
  state.players[0].tokens[0].progress = 2;
  assert.equal(getTrackIndexForProgress('red', 5), 6);

  state = rollDice(state, 3);
  state = applyTokenMove(state, 0);

  assert.equal(state.players[0].tokens[0].progress, 7); // 5 + 2 boost!
  assert.equal(state.players[0].boostsHit, 1);
  assert.equal(state.lastEvent?.type, 'boost');
});

test('Plus mode reroll tile grants a bonus roll', () => {
  let state = createInitialState({ ...DEFAULT_CONFIG, mode: 'plus' });
  // Red progress 10 is track index 11 (reroll)
  state.players[0].tokens[0].progress = 6;
  assert.equal(getTrackIndexForProgress('red', 10), 11);

  state = rollDice(state, 4);
  state = applyTokenMove(state, 0);

  assert.equal(state.players[0].tokens[0].progress, 10);
  assert.equal(state.lastEvent?.type, 'reroll');
  assert.equal(state.activePlayerIndex, 0); // stays Red's turn
});

test('exact roll required to reach Home and wins when all 4 finish', () => {
  let state = createInitialState({ ...DEFAULT_CONFIG, mode: 'classic' });
  state.players[0].tokens[0].progress = HOME_PROGRESS;
  state.players[0].tokens[1].progress = HOME_PROGRESS;
  state.players[0].tokens[2].progress = HOME_PROGRESS;
  state.players[0].tokens[3].progress = 53; // needs exact 3

  // Overshoot 4 is invalid
  const overshoot = rollDice(state, 4);
  assert.equal(overshoot.validTokenIds.length, 0);

  // Exact 3 wins the game
  state = rollDice(state, 3);
  state = applyTokenMove(state, 3);
  assert.equal(state.players[0].tokens[3].progress, HOME_PROGRESS);
  assert.equal(state.winner, 'red');
  assert.equal(state.phase, 'finished');
  assert.equal(state.rankings.length, state.players.length);
  assert.equal(state.rankings[0], 'red');
});

test('bot AI prefers finishing token or capturing over plain move', () => {
  let state = createInitialState({ ...DEFAULT_CONFIG, mode: 'classic' });
  state.players[0].tokens[0].progress = 53; // can finish on 3
  state.players[0].tokens[1].progress = 10; // plain move on 3
  state = rollDice(state, 3);
  assert.equal(chooseBotTokenId(state), 0);
});
