import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isPolitePeer,
  MAX_VOICE_SIGNAL_BYTES,
  parseVoicePayload,
  resolveVoiceStatusForPeer,
  serializeVoicePayload,
  shouldInitiateOffer,
} from './voiceUtils';

test('shouldInitiateOffer assigns exactly one initiator per peer pair', () => {
  const a = 'uid_alpha';
  const b = 'uid_beta';
  assert.equal(shouldInitiateOffer(a, b), true);
  assert.equal(shouldInitiateOffer(b, a), false);
  assert.equal(isPolitePeer(a, b), false);
  assert.equal(isPolitePeer(b, a), true);
  assert.equal(shouldInitiateOffer(a, a), false);
});

test('serializeVoicePayload and parseVoicePayload round-trip and enforce byte limit', () => {
  const sample = { type: 'offer', sdp: 'v=0\r\no=- 123 2 IN IP4 127.0.0.1\r\n' };
  const encoded = serializeVoicePayload(sample);
  assert.deepEqual(parseVoicePayload(encoded), sample);
  assert.equal(parseVoicePayload('{not-json'), null);
  assert.throws(() =>
    serializeVoicePayload({ blob: 'x'.repeat(MAX_VOICE_SIGNAL_BYTES + 10) }),
  );
});

test('resolveVoiceStatusForPeer maps peer state and audio activity cleanly', () => {
  assert.equal(resolveVoiceStatusForPeer(undefined, false), 'off');
  assert.equal(
    resolveVoiceStatusForPeer(
      { uid: 'u1', displayName: 'A', color: 'red', muted: true },
      true,
    ),
    'muted',
  );
  assert.equal(
    resolveVoiceStatusForPeer(
      { uid: 'u1', displayName: 'A', color: 'red', muted: false },
      false,
    ),
    'live',
  );
  assert.equal(
    resolveVoiceStatusForPeer(
      { uid: 'u1', displayName: 'A', color: 'red', muted: false },
      true,
    ),
    'speaking',
  );
});
