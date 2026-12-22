import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateChladniField,
  evaluateChladniGradient,
  createSandSimulation,
  stepSandSimulation,
  applyScatterGust,
  prewarmSandSimulation,
} from './chladni';
import { PRESETS, interpolateHarmonicMode, dialToFrequencyHz } from './presets';

test('Chladni field stays bounded within [-1.05, 1.05] across plate coordinates', () => {
  for (const preset of PRESETS) {
    const mode = interpolateHarmonicMode(preset, preset.defaultDial);
    for (let x = -0.9; x <= 0.9; x += 0.3) {
      for (let y = -0.9; y <= 0.9; y += 0.3) {
        const z = evaluateChladniField(x, y, mode);
        assert.ok(Number.isFinite(z), 'Field value must be finite');
        assert.ok(z >= -1.05 && z <= 1.05, `Field out of range: ${z}`);
      }
    }
  }
});

test('Chladni gradient points uphill of Z^2 so -grad moves toward nodal lines', () => {
  const mode = interpolateHarmonicMode(PRESETS[0], 40);
  const x = 0.23;
  const y = 0.17;
  const { gx, gy, z } = evaluateChladniGradient(x, y, mode);
  const step = 0.004;
  const mag = Math.hypot(gx, gy) || 1;
  const zNext = evaluateChladniField(x - (gx / mag) * step, y - (gy / mag) * step, mode);
  assert.ok(
    zNext * zNext <= z * z + 1e-5,
    `Expected downhill step to reduce Z^2 (${zNext * zNext} <= ${z * z})`
  );
});

test('Sand simulation keeps all grains inside plate boundary after steps, smear, and scatter', () => {
  const sim = createSandSimulation(400, 12345);
  const mode = interpolateHarmonicMode(PRESETS[2], 65);

  prewarmSandSimulation(sim, mode, 25);
  applyScatterGust(sim, 0.4, 2.0);

  for (let i = 0; i < 30; i++) {
    stepSandSimulation(sim, {
      dt: 1 / 60,
      mode,
      resonanceEnergy: 0.9,
      damping: 0.88,
      tiltX: 0.5,
      tiltY: -0.3,
      phaseDrift: i * 0.05,
      smear: {
        x: 0.1,
        y: -0.1,
        vx: 2.5,
        vy: -1.8,
        radius: 0.3,
        strength: 1.0,
      },
    });
  }

  for (let i = 0; i < sim.count; i++) {
    const r = Math.hypot(sim.x[i], sim.y[i]);
    assert.ok(Number.isFinite(r), `Grain ${i} has non-finite position`);
    assert.ok(r <= 0.96, `Grain ${i} escaped circular plate boundary: r=${r}`);
  }
});

test('Preset frequency interpolation is strictly monotonic with dial value', () => {
  for (const preset of PRESETS) {
    const f0 = dialToFrequencyHz(preset, 0);
    const f50 = dialToFrequencyHz(preset, 50);
    const f100 = dialToFrequencyHz(preset, 100);
    assert.equal(f0, preset.minHz);
    assert.equal(f100, preset.maxHz);
    assert.ok(f0 < f50 && f50 < f100);
  }
});
