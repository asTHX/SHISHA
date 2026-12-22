import React, { useEffect, useRef } from 'react';
import {
  createSpringState,
  getVernierTickIndex,
  snapVernierValue,
  stepSpring,
} from '../engine/spring';
import { clamp } from '../engine/presets';
import { triggerHaptic } from '../utils/haptics';
import type { AcousticAudioEngine } from '../engine/audio';

interface VernierDialProps {
  value: number; // 0..100
  frequencyHz: number;
  harmonicRatio: string;
  audioRef: React.MutableRefObject<AcousticAudioEngine | null>;
  onChange: (nextValue: number) => void;
  onUserActivity: () => void;
}

const PIXELS_PER_UNIT = 7.2; // spacing between discrete 1-unit vernier notches
const TOTAL_TICKS = 100;

export const VernierDial: React.FC<VernierDialProps> = ({
  value,
  frequencyHz,
  harmonicRatio,
  audioRef,
  onChange,
  onUserActivity,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);

  const springRef = useRef(createSpringState(value));
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const lastMoveTimeRef = useRef(0);
  const dragVelocityRef = useRef(0);
  const lastTickIdxRef = useRef(getVernierTickIndex(value));
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const rafIdRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);

  const ensureSpringLoop = React.useCallback(() => {
    if (rafIdRef.current !== null) return;
    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastFrameRef.current) / 1000, 0.04);
      lastFrameRef.current = now;

      let keepRunning = false;

      if (!draggingRef.current) {
        const prevVal = springRef.current.value;
        springRef.current = stepSpring(
          springRef.current,
          { stiffness: 220, damping: 26, precision: 0.01 },
          dt
        );

        const nextVal = springRef.current.value;
        if (Math.abs(nextVal - prevVal) > 0.004) {
          onChangeRef.current(clamp(nextVal, 0, 100));
        }

        const tickIdx = getVernierTickIndex(nextVal);
        if (tickIdx !== lastTickIdxRef.current) {
          lastTickIdxRef.current = tickIdx;
          const isMajor = tickIdx % 10 === 0;
          audioRef.current?.playVernierTick(isMajor);
          triggerHaptic('tick');
        }

        if (
          Math.abs(springRef.current.value - springRef.current.target) > 0.01 ||
          Math.abs(springRef.current.velocity) > 0.02
        ) {
          keepRunning = true;
        }
      }

      if (stripRef.current) {
        const offsetPx = -springRef.current.value * PIXELS_PER_UNIT;
        stripRef.current.style.transform = `translate3d(${offsetPx.toFixed(2)}px, 0, 0)`;
      }

      if (keepRunning) {
        rafIdRef.current = requestAnimationFrame(tick);
      } else {
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = requestAnimationFrame(tick);
  }, [audioRef]);

  // Sync external preset switches into spring target
  useEffect(() => {
    if (!draggingRef.current) {
      springRef.current.target = value;
      ensureSpringLoop();
    }
  }, [value, ensureSpringLoop]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    audioRef.current?.unlock();
    onUserActivity();

    draggingRef.current = true;
    lastXRef.current = e.clientX;
    lastMoveTimeRef.current = performance.now();
    dragVelocityRef.current = 0;
    springRef.current.velocity = 0;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;

    const now = performance.now();
    const dx = e.clientX - lastXRef.current;
    const dtMs = Math.max(4, now - lastMoveTimeRef.current);
    lastXRef.current = e.clientX;
    lastMoveTimeRef.current = now;

    onUserActivity();

    const deltaUnits = -dx / PIXELS_PER_UNIT;
    const nextRaw = clamp(springRef.current.value + deltaUnits, 0, 100);
    springRef.current.value = nextRaw;
    springRef.current.target = nextRaw;

    if (stripRef.current) {
      stripRef.current.style.transform = `translate3d(${(-nextRaw * PIXELS_PER_UNIT).toFixed(2)}px, 0, 0)`;
    }

    // Exponentially smoothed velocity (units / second) for inertial coasting
    const instVel = (deltaUnits / dtMs) * 1000;
    dragVelocityRef.current = dragVelocityRef.current * 0.65 + instVel * 0.35;

    onChangeRef.current(nextRaw);

    const tickIdx = getVernierTickIndex(nextRaw);
    if (tickIdx !== lastTickIdxRef.current) {
      lastTickIdxRef.current = tickIdx;
      const isMajor = tickIdx % 10 === 0;
      audioRef.current?.playVernierTick(isMajor);
      triggerHaptic('tick');
    }
  };

  const handlePointerUp = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;

    // Project momentum coasting and snap cleanly to nearest discrete notch
    const projected = springRef.current.value + dragVelocityRef.current * 0.14;
    const snapped = snapVernierValue(projected, 0, 100, 1);
    springRef.current.target = snapped;
    springRef.current.velocity = clamp(dragVelocityRef.current * 0.45, -140, 140);
    ensureSpringLoop();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      audioRef.current?.unlock();
      onUserActivity();
      const next = snapVernierValue(springRef.current.target - 2, 0, 100, 1);
      springRef.current.target = next;
      ensureSpringLoop();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      audioRef.current?.unlock();
      onUserActivity();
      const next = snapVernierValue(springRef.current.target + 2, 0, 100, 1);
      springRef.current.target = next;
      ensureSpringLoop();
    }
  };

  const ticks = Array.from({ length: TOTAL_TICKS + 1 }, (_, i) => i);

  return (
    <div className="w-full px-6 select-none">
      {/* Unboxed precision tabular readout above the vernier scale */}
      <div className="flex items-baseline justify-between mb-2 px-0.5">
        <div className="flex items-baseline gap-1.5">
          <span
            data-testid="frequency-readout"
            className="font-mono-precision text-[15px] font-medium tracking-tight text-[#1A1F1E]"
          >
            {frequencyHz.toFixed(1)}
          </span>
          <span className="font-mono-precision text-[11px] text-[#1A1F1E]/50">
            Hz
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono-precision text-[11px] text-[#1A1F1E]/55">
          <span>{harmonicRatio}</span>
          <span aria-hidden="true">·</span>
          <span>{Math.round(value).toString().padStart(2, '0')}</span>
        </div>
      </div>

      {/* Interactive Vernier Ruler Strip */}
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="频率刻度拨轮"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value)}
        aria-valuetext={`${frequencyHz.toFixed(1)} Hz`}
        data-testid="vernier-dial"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        onContextMenu={(e) => e.preventDefault()}
        className="relative h-12 w-full overflow-hidden touch-none cursor-ew-resize flex items-center"
      >
        {/* Subtle horizontal datum hairline */}
        <div
          className="pointer-events-none absolute inset-x-0 top-[26px] h-px bg-[#1A1F1E]/10"
          aria-hidden="true"
        />

        {/* Moving vernier ticks strip centered at 50% */}
        <div
          ref={stripRef}
          className="pointer-events-none absolute left-1/2 top-0 h-full will-change-transform"
          style={{ transform: `translate3d(${(-value * PIXELS_PER_UNIT).toFixed(2)}px, 0, 0)` }}
        >
          {ticks.map((i) => {
            const isMajor = i % 10 === 0;
            const isMid = !isMajor && i % 5 === 0;
            return (
              <div
                key={i}
                className="absolute top-0 flex flex-col items-center"
                style={{
                  left: `${i * PIXELS_PER_UNIT}px`,
                  transform: 'translateX(-50%)',
                }}
              >
                <div
                  className={
                    isMajor
                      ? 'w-[1.2px] h-[18px] mt-[8px] bg-[#1A1F1E]/65'
                      : isMid
                        ? 'w-[1px] h-[13px] mt-[13px] bg-[#1A1F1E]/35'
                        : 'w-[0.8px] h-[8px] mt-[18px] bg-[#1A1F1E]/20'
                  }
                />
                {isMajor && (
                  <span className="font-mono-precision text-[9px] leading-none mt-1.5 text-[#1A1F1E]/40">
                    {i}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Edge fade masks matching canvas background (#EAECE8) */}
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-10"
          style={{
            background: 'linear-gradient(90deg, #EAECE8 0%, rgba(234,236,232,0) 100%)',
          }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-10"
          style={{
            background: 'linear-gradient(270deg, #EAECE8 0%, rgba(234,236,232,0) 100%)',
          }}
          aria-hidden="true"
        />

        {/* Fixed Vermilion Center Index Needle */}
        <div
          className="pointer-events-none absolute left-1/2 top-[3px] -translate-x-1/2 flex flex-col items-center"
          aria-hidden="true"
        >
          <div className="w-[3px] h-[3px] rounded-full bg-[#B83227] mb-[2px]" />
          <div className="w-[1.5px] h-[23px] bg-[#B83227]" />
        </div>
      </div>
    </div>
  );
};
