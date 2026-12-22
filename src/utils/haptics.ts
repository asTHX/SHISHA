import type { HapticType } from '../types/instrument';

let lastTickTime = 0;

const VIBRATE_PATTERNS: Record<HapticType, number | number[]> = {
  tick: 6,
  light: 12,
  medium: 22,
  heavy: [16, 26, 34],
};

/**
 * Unified haptic feedback helper.
 * Prioritizes native Android linear motor bridge (`window.AndroidBridge.haptic`)
 * and gracefully degrades to `navigator.vibrate` on standard mobile browsers.
 */
export function triggerHaptic(type: HapticType): void {
  if (typeof window === 'undefined') return;

  if (type === 'tick') {
    const now = performance.now();
    if (now - lastTickTime < 18) return;
    lastTickTime = now;
  }

  try {
    if (typeof window.AndroidBridge?.haptic === 'function') {
      window.AndroidBridge.haptic(type);
      return;
    }

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(VIBRATE_PATTERNS[type]);
    }
  } catch {
    // Silently ignore in restricted webviews or desktop browsers
  }
}
