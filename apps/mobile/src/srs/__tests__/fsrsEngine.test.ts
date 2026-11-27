import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rating } from 'ts-fsrs';
import {
  classifyDecayBand,
  computeRetrievability,
  deriveAutoRating,
  scheduleNextReview,
} from '../fsrsEngine';

test('auto rating maps critical sequence errors to Again and fluency slips to Hard', () => {
  assert.equal(
    deriveAutoRating({ correct: true, criticalSequenceError: true, latencyMs: 1000 }),
    Rating.Again,
  );
  assert.equal(
    deriveAutoRating({
      correct: true,
      latencyMs: 9000,
      timedBenchmarkMs: 4000,
    }),
    Rating.Hard,
  );
  assert.equal(
    deriveAutoRating({ correct: true, latencyMs: 2500, timedBenchmarkMs: 4000 }),
    Rating.Good,
  );
});

test('procedural_sequence critical error clamps post-lapse stability to <= 2.0 days', () => {
  const t0 = new Date('2026-11-01T12:00:00Z');
  const first = scheduleNextReview(
    null,
    'radio.transmission_flow_sequence',
    'procedural_sequence',
    1,
    { correct: true, latencyMs: 3000 },
    t0,
  );
  const mature = { ...first.nextCard, stability: 18.0, scheduled_days: 15.0 };

  const t1 = new Date('2026-11-16T12:00:00Z');
  const lapsed = scheduleNextReview(
    mature,
    'radio.transmission_flow_sequence',
    'procedural_sequence',
    1,
    { correct: false, criticalSequenceError: true, latencyMs: 4000 },
    t1,
  );

  assert.equal(lapsed.rating, Rating.Again);
  assert.ok(lapsed.nextCard.stability <= 2.0);
});

test('Field Ex Pause freezes elapsed days in retrievability and decay band calculation', () => {
  const withoutPause = computeRetrievability(5, 14, 0);
  const withPause = computeRetrievability(5, 14, 14);
  assert.equal(withPause, 1);
  assert.ok(withoutPause < 0.8);
  assert.equal(classifyDecayBand(withPause, 'procedural_sequence'), 'fresh');
  assert.equal(classifyDecayBand(0.7, 'procedural_sequence'), 'cracked_rusty');
  assert.equal(classifyDecayBand(0.55, 'procedural_sequence'), 'critical_drift');
});
