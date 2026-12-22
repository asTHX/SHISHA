export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass?: number;
  precision?: number;
}

export interface SpringState {
  value: number;
  velocity: number;
  target: number;
}

export function createSpringState(initialValue: number): SpringState {
  return {
    value: initialValue,
    velocity: 0,
    target: initialValue,
  };
}

/**
 * Semi-implicit Euler damped harmonic oscillator with sub-stepping for stability.
 */
export function stepSpring(
  state: SpringState,
  config: SpringConfig,
  dtSeconds: number
): SpringState {
  const mass = config.mass ?? 1;
  const precision = config.precision ?? 0.0005;
  const clampedDt = Math.min(Math.max(dtSeconds, 0), 0.05);

  if (clampedDt === 0) {
    return state;
  }

  // Sub-step into <= 8ms increments so stiff springs never diverge
  const steps = Math.max(1, Math.ceil(clampedDt / 0.008));
  const subDt = clampedDt / steps;

  let value = state.value;
  let velocity = state.velocity;
  const target = state.target;

  for (let i = 0; i < steps; i++) {
    const displacement = value - target;
    const springForce = -config.stiffness * displacement;
    const dampingForce = -config.damping * velocity;
    const acceleration = (springForce + dampingForce) / mass;

    velocity += acceleration * subDt;
    value += velocity * subDt;
  }

  if (Math.abs(value - target) < precision && Math.abs(velocity) < precision) {
    value = target;
    velocity = 0;
  }

  return { value, velocity, target };
}

/**
 * Rubber-band resistance curve for pinch-to-zoom and overscroll edges.
 */
export function rubberBandClamp(
  value: number,
  min: number,
  max: number,
  resistance = 0.28
): number {
  if (value < min) {
    const excess = min - value;
    return min - (excess * resistance) / (1 + excess * 1.4);
  }
  if (value > max) {
    const excess = value - max;
    return max + (excess * resistance) / (1 + excess * 1.4);
  }
  return value;
}

/**
 * Snaps a continuous vernier dial value to the nearest discrete notch step.
 */
export function snapVernierValue(value: number, min = 0, max = 100, step = 1): number {
  const clamped = Math.max(min, Math.min(max, value));
  return Math.round(clamped / step) * step;
}

/**
 * Computes discrete notch index for triggering acoustic ticks and haptics cleanly.
 */
export function getVernierTickIndex(value: number, step = 1): number {
  return Math.round(value / step);
}
