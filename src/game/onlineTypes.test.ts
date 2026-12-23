import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatBubblePreview,
  FRIEND_ID_REGEX,
  generateFriendId,
  MAX_CHAT_MESSAGE_LENGTH,
  normalizeFriendId,
  normalizeRoomCode,
  ROOM_CODE_REGEX,
  sanitizeChatMessage,
  sanitizeDisplayName,
} from './onlineTypes';

test('generateFriendId always matches LP-XXXXXX format', () => {
  for (let i = 0; i < 20; i++) {
    const id = generateFriendId();
    assert.match(id, FRIEND_ID_REGEX);
  }
});

test('normalizeFriendId handles spaces, lowercase, missing LP- prefix, and missing hyphen', () => {
  assert.equal(normalizeFriendId(' lp-4k9m2x '), 'LP-4K9M2X');
  assert.equal(normalizeFriendId('lp 4k9m2x'), 'LP-4K9M2X');
  assert.equal(normalizeFriendId('4k9m2x'), 'LP-4K9M2X');
  assert.equal(normalizeFriendId('LP-AB23'), 'LP-AB23');
});

test('normalizeRoomCode strips non-alphanumeric chars and clamps to 6 uppercase chars', () => {
  assert.equal(normalizeRoomCode(' ab-12 34 cd '), 'AB1234');
  assert.match(normalizeRoomCode('k9m2x7'), ROOM_CODE_REGEX);
});

test('sanitizeDisplayName trims, collapses spaces, applies fallback, and caps length', () => {
  assert.equal(sanitizeDisplayName('   ', 'Guest'), 'Guest');
  assert.equal(sanitizeDisplayName(null, 'Host'), 'Host');
  assert.equal(sanitizeDisplayName('  Aarav   Sharma  '), 'Aarav Sharma');
  assert.equal(sanitizeDisplayName('A'.repeat(40)).length, 24);
});

test('sanitizeChatMessage collapses whitespace and enforces max length', () => {
  assert.equal(sanitizeChatMessage('   hello   world!  '), 'hello world!');
  assert.equal(sanitizeChatMessage('   '), '');
  assert.equal(sanitizeChatMessage('x'.repeat(220)).length, MAX_CHAT_MESSAGE_LENGTH);
});

test('formatBubblePreview leaves short messages intact and truncates long messages', () => {
  assert.equal(formatBubblePreview('Nice roll!'), 'Nice roll!');
  const long = formatBubblePreview('Bhai mera 6 aa gaya ab bhaag kar aata hoon!', 24);
  assert.ok(long.endsWith('…'));
  assert.ok(long.length <= 24);
});
