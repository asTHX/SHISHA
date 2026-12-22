import type { HarmonicMode } from '../types/instrument';
import { clamp } from './presets';

const PI = Math.PI;
const GRID_SIZE = 64; // 64x64 cached standing-wave potential field (~4,096 evals vs 17,000+ per frame)

/**
 * Evaluates the normalized Chladni + circular drumhead standing-wave amplitude Z(x, y) in [-1, 1].
 * Nodal lines occur where Z(x, y) == 0; grains settle onto these lines.
 */
export function evaluateChladniField(
  x: number,
  y: number,
  mode: HarmonicMode,
  phaseDrift = 0
): number {
  const nPi = mode.n * PI;
  const mPi = mode.m * PI;
  const cosNx = Math.cos(nPi * x);
  const cosMy = Math.cos(mPi * y);
  const cosMx = Math.cos(mPi * x);
  const cosNy = Math.cos(nPi * y);

  const rectRaw = cosNx * cosMy + mode.symmetrySign * cosMx * cosNy;
  const rectNorm = rectRaw / (1 + Math.abs(mode.symmetrySign) || 1);

  const r = Math.sqrt(x * x + y * y);
  const theta = Math.atan2(y, x);
  const angular =
    mode.radialOrder < 0.1
      ? 1
      : Math.cos(mode.radialOrder * theta + mode.phaseOffset + phaseDrift * 0.25);
  const radial = Math.sin(mode.radialFreq * PI * r - phaseDrift * 0.18);
  const polarNorm = angular * radial;

  const blend = clamp(mode.radialBlend, 0, 1);
  return rectNorm * (1 - blend) + polarNorm * blend;
}

/**
 * Computes the analytical/central-difference gradient of Z(x, y)^2 so grains migrate toward Z = 0.
 */
export function evaluateChladniGradient(
  x: number,
  y: number,
  mode: HarmonicMode,
  phaseDrift = 0,
  eps = 0.008
): { gx: number; gy: number; z: number } {
  const z = evaluateChladniField(x, y, mode, phaseDrift);
  const zx1 = evaluateChladniField(x + eps, y, mode, phaseDrift);
  const zx0 = evaluateChladniField(x - eps, y, mode, phaseDrift);
  const zy1 = evaluateChladniField(x, y + eps, mode, phaseDrift);
  const zy0 = evaluateChladniField(x, y - eps, mode, phaseDrift);

  const inv2Eps = 1 / (2 * eps);
  const gx = 2 * z * (zx1 - zx0) * inv2Eps;
  const gy = 2 * z * (zy1 - zy0) * inv2Eps;
  return { gx, gy, z };
}

export interface SmearImpulse {
  x: number; // normalized plate coords [-1, 1]
  y: number;
  vx: number;
  vy: number;
  radius: number;
  strength: number;
}

export const FIELD_GRID_SIZE = GRID_SIZE;

export interface SandSimulation {
  count: number;
  x: Float32Array;
  y: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  size: Float32Array;
  tone: Float32Array;
  ridgeOffset: Float32Array; // subtle organic thickness across nodal valleys
  seed: number;
  // Precomputed 64x64 standing-wave field grid for zero-trig particle updates
  fieldGrid: Float32Array;
  lastFieldKey: string;
}

function nextRandom(sim: SandSimulation): number {
  let t = (sim.seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function createSandSimulation(count = 3000, seed = 202604): SandSimulation {
  const sim: SandSimulation = {
    count,
    x: new Float32Array(count),
    y: new Float32Array(count),
    vx: new Float32Array(count),
    vy: new Float32Array(count),
    size: new Float32Array(count),
    tone: new Float32Array(count),
    ridgeOffset: new Float32Array(count),
    seed,
    fieldGrid: new Float32Array(GRID_SIZE * GRID_SIZE),
    lastFieldKey: '',
  };

  for (let i = 0; i < count; i++) {
    const r = Math.sqrt(nextRandom(sim)) * 0.94;
    const angle = nextRandom(sim) * PI * 2;
    sim.x[i] = Math.cos(angle) * r;
    sim.y[i] = Math.sin(angle) * r;
    sim.vx[i] = 0;
    sim.vy[i] = 0;
    const u = nextRandom(sim);
    // Fuller mineral sand grain profile for lush calligraphic ridges
    sim.size[i] = 1.15 + u * u * 1.45;
    sim.tone[i] = 0.42 + nextRandom(sim) * 0.54;
    // Triangular distribution around 0 gives natural sand-pile width on nodal ridges
    sim.ridgeOffset[i] = (nextRandom(sim) + nextRandom(sim) - 1) * 0.068;
  }

  return sim;
}

function updateFieldGridIfNeeded(
  sim: SandSimulation,
  mode: HarmonicMode,
  phaseDrift: number
): void {
  const key = [
    mode.n.toFixed(2),
    mode.m.toFixed(2),
    mode.symmetrySign.toFixed(2),
    mode.radialOrder.toFixed(2),
    mode.radialFreq.toFixed(2),
    mode.radialBlend.toFixed(2),
    mode.phaseOffset.toFixed(2),
    (Math.round(phaseDrift * 12) / 12).toFixed(2),
  ].join('|');

  if (key === sim.lastFieldKey) return;
  sim.lastFieldKey = key;

  const grid = sim.fieldGrid;
  const invSpan = 2 / (GRID_SIZE - 1);

  for (let gy = 0; gy < GRID_SIZE; gy++) {
    const y = gy * invSpan - 1;
    const rowOffset = gy * GRID_SIZE;
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      const x = gx * invSpan - 1;
      grid[rowOffset + gx] = evaluateChladniField(x, y, mode, phaseDrift);
    }
  }
}

/**
 * Applies a poetic sweeping gust across the plate so the user can watch the sand re-crystallize.
 */
export function applyScatterGust(sim: SandSimulation, angleRad = -0.55, power = 1.65): void {
  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);

  for (let i = 0; i < sim.count; i++) {
    const r1 = nextRandom(sim) - 0.5;
    const r2 = nextRandom(sim) - 0.5;
    const swirlX = -sim.y[i] * 0.65;
    const swirlY = sim.x[i] * 0.65;
    const gust = power * (0.45 + nextRandom(sim) * 0.85);

    sim.vx[i] += (cosA * 0.7 + swirlX + r1 * 1.6) * gust;
    sim.vy[i] += (sinA * 0.7 + swirlY + r2 * 1.6) * gust;
  }
}

export interface StepSandParams {
  dt: number;
  mode: HarmonicMode;
  resonanceEnergy: number;
  damping: number;
  tiltX: number;
  tiltY: number;
  phaseDrift: number;
  smear?: SmearImpulse | null;
}

const PLATE_BOUNDARY = 0.955;

export function stepSandSimulation(sim: SandSimulation, params: StepSandParams): void {
  const dt = Math.min(Math.max(params.dt, 0), 0.04);
  if (dt <= 0) return;

  const { mode, resonanceEnergy, damping, tiltX, tiltY, phaseDrift, smear } = params;
  updateFieldGridIfNeeded(sim, mode, phaseDrift);

  const grid = sim.fieldGrid;
  const maxIdx = GRID_SIZE - 2;
  const halfScale = (GRID_SIZE - 1) * 0.5;
  const invCellSize = (GRID_SIZE - 1) * 0.25;

  const frameDamping = Math.pow(clamp(damping, 0.75, 0.96), dt * 60);
  const nodalPull = (0.3 + resonanceEnergy * 1.85) * dt;
  const jitterAmp = (0.048 + resonanceEnergy * 0.54) * Math.sqrt(dt);
  const gravityScale = (0.045 + resonanceEnergy * 0.16) * dt;

  const hasSmear = smear != null && smear.strength > 0.001;
  const smearR2 = hasSmear ? smear.radius * smear.radius : 0;

  for (let i = 0; i < sim.count; i++) {
    let px = sim.x[i];
    let py = sim.y[i];
    let vx = sim.vx[i];
    let vy = sim.vy[i];

    const fx = clamp((px + 1) * halfScale, 1, maxIdx);
    const fy = clamp((py + 1) * halfScale, 1, maxIdx);
    const ix = fx | 0;
    const iy = fy | 0;
    const tx = fx - ix;
    const ty = fy - iy;

    const row0 = iy * GRID_SIZE + ix;
    const row1 = row0 + GRID_SIZE;

    const z00 = grid[row0];
    const z10 = grid[row0 + 1];
    const z01 = grid[row1];
    const z11 = grid[row1 + 1];

    const zTop = z00 + (z10 - z00) * tx;
    const zBot = z01 + (z11 - z01) * tx;
    // Offset Z slightly per grain so sand heaps into lush sculptural ribbons instead of 1px lines
    const zRaw = zTop + (zBot - zTop) * ty;
    const z = zRaw - sim.ridgeOffset[i];

    const dzdx = ((z10 - z00) * (1 - ty) + (z11 - z01) * ty) * (2 * invCellSize);
    const dzdy = ((z01 - z00) * (1 - tx) + (z11 - z10) * tx) * (2 * invCellSize);

    const gx = 2 * z * dzdx;
    const gy = 2 * z * dzdy;
    const absZ = Math.abs(zRaw);

    const forceX = clamp(-gx, -4.5, 4.5) * nodalPull;
    const forceY = clamp(-gy, -4.5, 4.5) * nodalPull;

    const rX = nextRandom(sim) - 0.5;
    const rY = nextRandom(sim) - 0.5;
    const localBounce = absZ * absZ * jitterAmp;

    vx += forceX + rX * localBounce + tiltX * gravityScale * (0.2 + absZ);
    vy += forceY + rY * localBounce + tiltY * gravityScale * (0.2 + absZ);

    if (hasSmear && smear) {
      const dx = px - smear.x;
      const dy = py - smear.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < smearR2) {
        const dist = Math.sqrt(d2) + 0.0001;
        const falloff = 1 - dist / smear.radius;
        const weight = falloff * falloff * smear.strength;
        const radialPush = 0.55 * weight * dt * 60;
        vx += smear.vx * weight * 0.28 + (dx / dist) * radialPush * 0.06;
        vy += smear.vy * weight * 0.28 + (dy / dist) * radialPush * 0.06;
      }
    }

    vx *= frameDamping;
    vy *= frameDamping;

    const speed2 = vx * vx + vy * vy;
    if (speed2 > 6.25) {
      const inv = 2.5 / Math.sqrt(speed2);
      vx *= inv;
      vy *= inv;
    }

    px += vx * dt;
    py += vy * dt;

    const r2 = px * px + py * py;
    if (r2 > PLATE_BOUNDARY * PLATE_BOUNDARY) {
      const r = Math.sqrt(r2);
      const nx = px / r;
      const ny = py / r;
      px = nx * PLATE_BOUNDARY;
      py = ny * PLATE_BOUNDARY;

      const dot = vx * nx + vy * ny;
      if (dot > 0) {
        vx -= 1.45 * dot * nx;
        vy -= 1.45 * dot * ny;
      }
    }

    sim.x[i] = px;
    sim.y[i] = py;
    sim.vx[i] = vx;
    sim.vy[i] = vy;
  }
}

export function prewarmSandSimulation(
  sim: SandSimulation,
  mode: HarmonicMode,
  steps = 40
): void {
  for (let i = 0; i < steps; i++) {
    stepSandSimulation(sim, {
      dt: 0.022,
      mode,
      resonanceEnergy: 0.78,
      damping: 0.87,
      tiltX: 0,
      tiltY: 0,
      phaseDrift: 0,
      smear: null,
    });
  }
}
