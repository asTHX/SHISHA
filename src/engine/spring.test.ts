import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSpringState,
  stepSpring,
  rubberBandClamp,
  snapVernierValue,
  getVernierTickIndex,
} from './spring';

test('spring converges smoothly to target without diverging', () => {
  let s = createSpringState(0);
  s.target = 100;

  for (let i = 0; i < 180; i++) {
    s = stepSpring(s, { stiffness: 260, damping: 28 }, 1 / 60);
  }

  assert.ok(Math.abs(s.value - 100) < 0.05, `Expected convergence near 100, got ${s.value}`);
  assert.ok(Math.abs(s.velocity) < 0.05, `Expected low settling velocity, got ${s.velocity}`);
});

test('spring handles zero dt cleanly without NaN', () => {
  const s = createSpringState(42);
  s.target = 80;
  const next = stepSpring(s, { stiffness: 300, damping: 24 }, 0);
  assert.equal(next.value, 42);
  assert.equal(next.velocity, 0);
});

test('rubberBandClamp preserves interior range and resists overshoot', () => {
  assert.equal(rubberBandClamp(1.0, 0.78, 1.45), 1.0);
  const below = rubberBandClamp(0.5, 0.78, 1.45);
  assert.ok(below < 0.78 && below > 0.5, `Expected damped undershoot, got ${below}`);
  const above = rubberBandClamp(1.9, 0.78, 1.45);
  assert.ok(above > 1.45 && above < 1.9, `Expected damped overshoot, got ${above}`);
});

test('vernier snapping and tick indexing stay bounded and discrete', () => {
  assert.equal(snapVernierValue(-12, 0, 100, 1), 0);
  assert.equal(snapVernierValue(140, 0, 100, 1), 100);
  assert.equal(snapVernierValue(36.6, 0, 100, 1), 37);
  assert.equal(getVernierTickIndex(36.4, 1), 36);
  assert.equal(getVernierTickIndex(36.6, 1), 37);
});
