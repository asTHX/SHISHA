import React, { useEffect, useRef, useState } from 'react';
import { createSpringState, stepSpring } from '../engine/spring';
import { triggerHaptic } from '../utils/haptics';

interface ResonateButtonProps {
  holding: boolean;
  onHoldChange: (active: boolean) => void;
  onPulse: () => void;
  onUnlockAudio: () => void;
  onUserActivity: () => void;
}

/**
 * Sculptural circular hold-to-resonate core thumb key with damped spring compression
 * and hairline vermilion acoustic energy ring.
 */
export const ResonateButton: React.FC<ResonateButtonProps> = ({
  holding,
  onHoldChange,
  onPulse,
  onUnlockAudio,
  onUserActivity,
}) => {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const ringRef = useRef<SVGCircleElement | null>(null);

  const scaleSpringRef = useRef(createSpringState(1));
  const chargeSpringRef = useRef(createSpringState(0));
  const pressStartRef = useRef<number>(0);
  const isPressedRef = useRef(false);
  const [pressedVisual, setPressedVisual] = useState(false);

  const holdingRef = useRef(holding);
  holdingRef.current = holding;
  const rafIdRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  const ensureSpringLoop = React.useCallback(() => {
    if (rafIdRef.current !== null) return;
    lastTimeRef.current = performance.now();
    const circumference = 2 * Math.PI * 29;

    const animate = (now: number) => {
      const dt = Math.min((now - lastTimeRef.current) / 1000, 0.04);
      lastTimeRef.current = now;

      scaleSpringRef.current.target = isPressedRef.current ? 0.91 : 1.0;
      chargeSpringRef.current.target = holdingRef.current || isPressedRef.current ? 1 : 0;

      scaleSpringRef.current = stepSpring(
        scaleSpringRef.current,
        { stiffness: 360, damping: 24, precision: 0.0005 },
        dt
      );
      chargeSpringRef.current = stepSpring(
        chargeSpringRef.current,
        { stiffness: 120, damping: 18, precision: 0.001 },
        dt
      );

      if (buttonRef.current) {
        buttonRef.current.style.transform = `scale(${scaleSpringRef.current.value.toFixed(4)})`;
      }

      if (ringRef.current) {
        const progress = Math.max(0, Math.min(1, chargeSpringRef.current.value));
        ringRef.current.style.strokeDashoffset = `${(circumference * (1 - progress)).toFixed(2)}`;
        ringRef.current.style.opacity = progress > 0.01 ? '1' : '0';
      }

      const scaleSettled =
        Math.abs(scaleSpringRef.current.value - scaleSpringRef.current.target) < 0.0008 &&
        Math.abs(scaleSpringRef.current.velocity) < 0.002;
      const chargeSettled =
        Math.abs(chargeSpringRef.current.value - chargeSpringRef.current.target) < 0.002 &&
        Math.abs(chargeSpringRef.current.velocity) < 0.002;

      if (!scaleSettled || !chargeSettled) {
        rafIdRef.current = requestAnimationFrame(animate);
      } else {
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = requestAnimationFrame(animate);
  }, []);

  useEffect(() => {
    ensureSpringLoop();
  }, [holding, ensureSpringLoop]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    onUnlockAudio();
    onUserActivity();

    isPressedRef.current = true;
    pressStartRef.current = performance.now();
    setPressedVisual(true);
    ensureSpringLoop();
    triggerHaptic('medium');
    onHoldChange(true);
  };

  const handlePointerRelease = () => {
    if (!isPressedRef.current) return;
    isPressedRef.current = false;
    setPressedVisual(false);
    ensureSpringLoop();
    onHoldChange(false);

    const elapsed = performance.now() - pressStartRef.current;
    if (elapsed < 220) {
      onPulse();
      triggerHaptic('light');
    } else {
      triggerHaptic('light');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!isPressedRef.current) {
        onUnlockAudio();
        onUserActivity();
        isPressedRef.current = true;
        setPressedVisual(true);
        triggerHaptic('medium');
        onHoldChange(true);
      }
    }
  };

  const handleKeyUp = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      handlePointerRelease();
    }
  };

  const isActive = holding || pressedVisual;
  const circumference = 2 * Math.PI * 29;

  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label="长按共鸣"
      aria-pressed={isActive}
      data-testid="resonate-button"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerRelease}
      onPointerCancel={handlePointerRelease}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onContextMenu={(e) => e.preventDefault()}
      className="relative flex items-center justify-center w-[64px] h-[64px] rounded-full touch-none select-none cursor-pointer will-change-transform"
    >
      {/* Subtle sculpted stone dish */}
      <span
        className="absolute inset-0 rounded-full border border-[#1A1F1E]/20 transition-colors duration-200"
        style={{
          background: isActive
            ? 'radial-gradient(circle at 38% 35%, #E3E5DF 0%, #D9DDD6 100%)'
            : 'radial-gradient(circle at 35% 32%, #F4F5F2 0%, #E5E7E2 100%)',
          boxShadow: isActive
            ? 'inset 0 1px 4px rgba(26,31,30,0.12)'
            : '0 4px 12px rgba(26,31,30,0.06), inset 0 1px 0 rgba(255,255,255,0.65)',
        }}
        aria-hidden="true"
      />

      {/* Hairline vermilion resonance ring */}
      <svg
        viewBox="0 0 64 64"
        className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
        aria-hidden="true"
      >
        <circle
          ref={ringRef}
          cx="32"
          cy="32"
          r="29"
          fill="none"
          stroke="#B83227"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference}
          style={{ opacity: 0 }}
        />
      </svg>

      {/* Minimalist harmonic concentric core mark */}
      <svg
        viewBox="0 0 28 28"
        className="relative z-10 w-7 h-7 pointer-events-none"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="14"
          cy="14"
          r="8.5"
          stroke="#1A1F1E"
          strokeOpacity={isActive ? '0.68' : '0.32'}
          strokeWidth="1"
        />
        <circle
          cx="14"
          cy="14"
          r={isActive ? '3.4' : '2.6'}
          fill={isActive ? '#B83227' : '#1A1F1E'}
          className="transition-all duration-150"
        />
      </svg>
    </button>
  );
};
