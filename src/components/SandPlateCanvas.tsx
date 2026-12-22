import React, { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import type { InstrumentPreset, KeepsakeData, TiltVector } from '../types/instrument';
import {
  applyScatterGust,
  createSandSimulation,
  prewarmSandSimulation,
  stepSandSimulation,
  type SandSimulation,
  type SmearImpulse,
} from '../engine/chladni';
import {
  clamp,
  dialToFrequencyHz,
  formatHarmonicRatio,
  interpolateHarmonicMode,
  lerp,
} from '../engine/presets';
import { createSpringState, rubberBandClamp, stepSpring } from '../engine/spring';
import { renderKeepsakeWallpaper } from '../engine/keepsake';
import type { AcousticAudioEngine } from '../engine/audio';
import { triggerHaptic } from '../utils/haptics';

export interface SandPlateHandle {
  scatter: () => void;
  pulseResonance: () => void;
  captureKeepsake: () => KeepsakeData;
}

interface SandPlateCanvasProps {
  preset: InstrumentPreset;
  dialValue: number;
  externalHold: boolean;
  tiltRef: React.MutableRefObject<TiltVector>;
  audioRef: React.MutableRefObject<AcousticAudioEngine | null>;
  autostart: boolean;
  paused?: boolean;
  onSwipePreset: (direction: -1 | 1) => void;
  onUserActivity: () => void;
  onPlateHoldChange: (holding: boolean) => void;
  onTouchParallax: (nx: number, ny: number) => void;
  onZoomChange?: (zoom: number) => void;
}

interface PointerPoint {
  x: number;
  y: number;
  startX: number;
  startY: number;
  startTime: number;
}

interface RippleEcho {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

export const SandPlateCanvas = forwardRef<SandPlateHandle, SandPlateCanvasProps>(
  function SandPlateCanvas(
    {
      preset,
      dialValue,
      externalHold,
      tiltRef,
      audioRef,
      autostart,
      paused = false,
      onSwipePreset,
      onUserActivity,
      onPlateHoldChange,
      onTouchParallax,
      onZoomChange,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    // Live reactive props mirrored into refs so the rAF loop mounts once cleanly
    const presetRef = useRef(preset);
    presetRef.current = preset;

    const dialRef = useRef(dialValue);
    dialRef.current = dialValue;

    const externalHoldRef = useRef(externalHold);
    externalHoldRef.current = externalHold;

    const pausedRef = useRef(paused);
    pausedRef.current = paused;

    const callbacksRef = useRef({
      onSwipePreset,
      onUserActivity,
      onPlateHoldChange,
      onTouchParallax,
      onZoomChange,
    });
    callbacksRef.current = {
      onSwipePreset,
      onUserActivity,
      onPlateHoldChange,
      onTouchParallax,
      onZoomChange,
    };

    // Physics & visual state refs
    const simRef = useRef<SandSimulation | null>(null);
    const zoomSpringRef = useRef(createSpringState(1));
    const energySpringRef = useRef(createSpringState(0.24));
    const lightAngleSpringRef = useRef(createSpringState(preset.lightAngleDeg));
    const entranceSpringRef = useRef(createSpringState(autostart ? 1 : 0));

    // Smoothly morphed harmonic parameters for buttery preset/dial transitions
    const currentModeRef = useRef(interpolateHarmonicMode(preset, dialValue));

    // Pointer tracking for single-finger smear, long-press charge, pinch zoom, and swipe
    const pointersRef = useRef<Map<number, PointerPoint>>(new Map());
    const smearRef = useRef<SmearImpulse | null>(null);
    const plateHoldRef = useRef(false);
    const holdTimerRef = useRef<number | null>(null);
    const holdPointRef = useRef<{ x: number; y: number } | null>(null);
    const pinchInitialDistRef = useRef<number | null>(null);
    const pinchInitialZoomRef = useRef<number>(1);
    const echoesRef = useRef<RippleEcho[]>([]);
    const pulseBoostRef = useRef<number>(0);

    // Plate geometry cache in CSS pixels
    const geomRef = useRef({ cx: 195, cy: 260, radius: 138, width: 390, height: 540 });

    // Initialize simulation once
    if (!simRef.current) {
      const sim = createSandSimulation(3000, 20261221);
      prewarmSandSimulation(sim, interpolateHarmonicMode(preset, dialValue), autostart ? 46 : 26);
      simRef.current = sim;
    }

    useImperativeHandle(ref, () => ({
      scatter: () => {
        if (!simRef.current) return;
        const angle = -0.7 + Math.random() * 1.4;
        applyScatterGust(simRef.current, angle, 1.85);
        pulseBoostRef.current = 0.55;
      },
      pulseResonance: () => {
        pulseBoostRef.current = 1.0;
      },
      captureKeepsake: () => {
        const currentPreset = presetRef.current;
        const freq = dialToFrequencyHz(currentPreset, dialRef.current);
        const mode = interpolateHarmonicMode(currentPreset, dialRef.current);
        const ratio = formatHarmonicRatio(mode);
        const sim = simRef.current ?? createSandSimulation(3400);
        return renderKeepsakeWallpaper({
          sim,
          preset: currentPreset,
          frequencyHz: freq,
          harmonicRatioLabel: ratio,
          tiltX: tiltRef.current.x,
          tiltY: tiltRef.current.y,
          zoom: zoomSpringRef.current.value,
        });
      },
    }));

    // Update target light angle when preset changes
    useEffect(() => {
      lightAngleSpringRef.current.target = preset.lightAngleDeg;
      pulseBoostRef.current = Math.max(pulseBoostRef.current, 0.72);
    }, [preset]);

    // Trigger short excitation shimmer whenever dial changes so grains actively sculpt
    useEffect(() => {
      pulseBoostRef.current = Math.max(pulseBoostRef.current, 0.65);
    }, [dialValue]);

    // Main animation & rendering loop (mounts once)
    useEffect(() => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) return;

      let rafId = 0;
      let timeoutId: number | null = null;
      let disposed = false;
      let lastTime = performance.now();
      let phaseDrift = 0;
      let dpr = Math.min(window.devicePixelRatio || 1, 2);

      // Cached offscreen compass azimuth ring (rebuilt only on resize)
      let ringCache: HTMLCanvasElement | null = null;
      let ringCacheSize = 0;

      // Tiny 64x64 offscreen canvas for subtle Monument Valley acoustic standing-wave relief wash
      const reliefCanvas = document.createElement('canvas');
      reliefCanvas.width = 64;
      reliefCanvas.height = 64;
      const reliefCtx = reliefCanvas.getContext('2d');
      const reliefImgData = reliefCtx ? reliefCtx.createImageData(64, 64) : null;
      let lastReliefKey = '';

      const updateReliefCanvas = (sim: SandSimulation) => {
        if (!reliefCtx || !reliefImgData || sim.lastFieldKey === lastReliefKey) return;
        lastReliefKey = sim.lastFieldKey;
        const data = reliefImgData.data;
        const grid = sim.fieldGrid;
        for (let i = 0; i < grid.length; i++) {
          const z = grid[i];
          const idx = i * 4;
          // Positive crests catch soft limestone light; negative troughs cast subtle ink shade
          if (z >= 0) {
            data[idx] = 250;
            data[idx + 1] = 251;
            data[idx + 2] = 248;
            data[idx + 3] = Math.min(28, Math.floor(z * 28));
          } else {
            data[idx] = 26;
            data[idx + 1] = 31;
            data[idx + 2] = 30;
            data[idx + 3] = Math.min(20, Math.floor(-z * 20));
          }
        }
        reliefCtx.putImageData(reliefImgData, 0, 0);
      };

      const rebuildRingCache = (radius: number) => {
        const size = Math.ceil(radius * 2.5);
        ringCacheSize = size;
        const off = document.createElement('canvas');
        off.width = Math.round(size * dpr);
        off.height = Math.round(size * dpr);
        const octx = off.getContext('2d');
        if (!octx) return;

        octx.scale(dpr, dpr);
        const half = size * 0.5;
        const outerR = radius * 1.115;

        octx.strokeStyle = 'rgba(26, 31, 30, 0.12)';
        octx.lineWidth = 0.9;
        octx.beginPath();
        octx.arc(half, half, outerR, 0, Math.PI * 2);
        octx.stroke();

        for (let deg = 0; deg < 360; deg += 6) {
          const rad = (deg * Math.PI) / 180;
          const isCardinal = deg % 90 === 0;
          const isMajor = deg % 30 === 0;
          const r0 = outerR;
          const r1 = outerR + (isCardinal ? 7.5 : isMajor ? 4.4 : 2.2);
          octx.strokeStyle = isCardinal
            ? 'rgba(184, 50, 39, 0.78)'
            : isMajor
              ? 'rgba(26, 31, 30, 0.28)'
              : 'rgba(26, 31, 30, 0.10)';
          octx.lineWidth = isCardinal ? 1.35 : 0.75;
          octx.beginPath();
          octx.moveTo(half + Math.cos(rad) * r0, half + Math.sin(rad) * r0);
          octx.lineTo(half + Math.cos(rad) * r1, half + Math.sin(rad) * r1);
          octx.stroke();
        }
        ringCache = off;
      };

      // Kick off 1.1s ritual entrance spring immediately
      entranceSpringRef.current.target = 1;

      const resize = () => {
        const rect = container.getBoundingClientRect();
        const width = Math.max(1, Math.round(rect.width));
        const height = Math.max(1, Math.round(rect.height));
        dpr = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;

        const minSide = Math.min(width, height);
        const radius = Math.max(88, Math.round(Math.min(width * 0.405, height * 0.385, minSide * 0.42)));
        geomRef.current = {
          cx: width * 0.5,
          cy: height * 0.505,
          radius,
          width,
          height,
        };
        rebuildRingCache(radius);
      };

      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(container);

      const scheduleNext = (frameCostMs: number) => {
        if (disposed) return;
        if (frameCostMs > 20) {
          timeoutId = window.setTimeout(() => {
            timeoutId = null;
            if (!disposed) rafId = requestAnimationFrame(renderFrame);
          }, 24);
        } else {
          rafId = requestAnimationFrame(renderFrame);
        }
      };

      const renderFrame = (now: number) => {
        if (disposed) return;
        if (pausedRef.current) {
          lastTime = now;
          timeoutId = window.setTimeout(() => {
            timeoutId = null;
            if (!disposed) rafId = requestAnimationFrame(renderFrame);
          }, 120);
          return;
        }
        const frameStart = performance.now();
        const dt = Math.min((now - lastTime) / 1000, 0.045);
        lastTime = now;

        const sim = simRef.current!;
        const activePreset = presetRef.current;
        const activeDial = dialRef.current;
        const isHolding = externalHoldRef.current || plateHoldRef.current;

        entranceSpringRef.current = stepSpring(
          entranceSpringRef.current,
          { stiffness: 52, damping: 14, precision: 0.001 },
          dt
        );
        zoomSpringRef.current = stepSpring(
          zoomSpringRef.current,
          { stiffness: 190, damping: 24, precision: 0.0005 },
          dt
        );
        lightAngleSpringRef.current = stepSpring(
          lightAngleSpringRef.current,
          { stiffness: 90, damping: 18, precision: 0.01 },
          dt
        );

        pulseBoostRef.current = Math.max(0, pulseBoostRef.current - dt * 0.85);

        const targetEnergy = isHolding
          ? 1.0
          : Math.max(0.14, pulseBoostRef.current * 0.78);
        energySpringRef.current.target = targetEnergy;
        energySpringRef.current = stepSpring(
          energySpringRef.current,
          { stiffness: 140, damping: 22, precision: 0.001 },
          dt
        );

        const energy = energySpringRef.current.value;
        const entrance = clamp(entranceSpringRef.current.value, 0, 1);

        const targetMode = interpolateHarmonicMode(activePreset, activeDial);
        const curMode = currentModeRef.current;
        const morphRate = 1 - Math.exp(-dt * 8.5);
        curMode.n = lerp(curMode.n, targetMode.n, morphRate);
        curMode.m = lerp(curMode.m, targetMode.m, morphRate);
        curMode.symmetrySign = lerp(curMode.symmetrySign, targetMode.symmetrySign, morphRate);
        curMode.radialOrder = lerp(curMode.radialOrder, targetMode.radialOrder, morphRate);
        curMode.radialFreq = lerp(curMode.radialFreq, targetMode.radialFreq, morphRate);
        curMode.radialBlend = lerp(curMode.radialBlend, targetMode.radialBlend, morphRate);
        curMode.phaseOffset = lerp(curMode.phaseOffset, targetMode.phaseOffset, morphRate);

        phaseDrift += dt * (0.09 + energy * 0.24);

        if (smearRef.current) {
          smearRef.current.strength *= Math.pow(0.84, dt * 60);
          smearRef.current.vx *= Math.pow(0.88, dt * 60);
          smearRef.current.vy *= Math.pow(0.88, dt * 60);
          if (smearRef.current.strength < 0.02) {
            smearRef.current = null;
            audioRef.current?.updateBrushWhisper(0);
          }
        }

        const tilt = tiltRef.current;
        stepSandSimulation(sim, {
          dt,
          mode: curMode,
          resonanceEnergy: energy,
          damping: activePreset.damping,
          tiltX: tilt.x,
          tiltY: tilt.y,
          phaseDrift,
          smear: smearRef.current,
        });
        updateReliefCanvas(sim);

        if (audioRef.current) {
          const freqHz = dialToFrequencyHz(activePreset, activeDial);
          const audioIntensity = isHolding
            ? Math.min(1, energy * 0.95)
            : Math.max(0, (energy - 0.22) * 0.28);
          audioRef.current.updateResonance(freqHz, activePreset.overtoneRatio, audioIntensity);
        }

        const { cx, cy, radius, width, height } = geomRef.current;
        const zoom = zoomSpringRef.current.value;
        const activeRadius = radius * (0.9 + 0.1 * entrance);

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, width, height);

        const parallaxX = tilt.x * 6;
        const parallaxY = tilt.y * 6;
        const plateCx = cx + parallaxX * 0.45;
        const plateCy = cy + parallaxY * 0.45;

        const lightRad = (lightAngleSpringRef.current.value * Math.PI) / 180;
        const lx = Math.cos(lightRad) + tilt.x * 0.32;
        const ly = Math.sin(lightRad) + tilt.y * 0.32;

        // A. Cached outer engraved compass ring
        if (ringCache) {
          const ringCx = cx - parallaxX * 0.55;
          const ringCy = cy - parallaxY * 0.55;
          const drawSize = ringCacheSize * (0.9 + 0.1 * entrance);
          ctx.save();
          ctx.globalAlpha = entrance;
          ctx.drawImage(
            ringCache,
            ringCx - drawSize * 0.5,
            ringCy - drawSize * 0.5,
            drawSize,
            drawSize
          );
          ctx.restore();
        }

        // B. Sculptural Monument Valley directional cast shadow
        ctx.save();
        ctx.globalAlpha = entrance;
        const shadowOffsetX = -lx * 16;
        const shadowOffsetY = -ly * 16 + 6;
        const shadowGrad = ctx.createRadialGradient(
          plateCx + shadowOffsetX,
          plateCy + shadowOffsetY,
          activeRadius * 0.72,
          plateCx + shadowOffsetX,
          plateCy + shadowOffsetY,
          activeRadius * 1.18
        );
        shadowGrad.addColorStop(0, 'rgba(26, 31, 30, 0.125)');
        shadowGrad.addColorStop(0.62, 'rgba(26, 31, 30, 0.048)');
        shadowGrad.addColorStop(1, 'rgba(26, 31, 30, 0)');
        ctx.fillStyle = shadowGrad;
        ctx.beginPath();
        ctx.arc(
          plateCx + shadowOffsetX,
          plateCy + shadowOffsetY,
          activeRadius * 1.18,
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.restore();

        // C. Active acoustic resonance halo when bowing / holding
        if (energy > 0.28) {
          const haloStrength = clamp((energy - 0.28) / 0.72, 0, 1);
          const pulseWave = (Math.sin(now * 0.008) + 1) * 0.5;
          ctx.save();
          ctx.strokeStyle = `rgba(184, 50, 39, ${(haloStrength * (0.16 + pulseWave * 0.18)).toFixed(3)})`;
          ctx.lineWidth = 1.15;
          ctx.beginPath();
          ctx.arc(
            plateCx,
            plateCy,
            activeRadius * (1.02 + haloStrength * 0.035 + pulseWave * 0.014),
            0,
            Math.PI * 2
          );
          ctx.stroke();
          ctx.restore();
        }

        // D. Circular sculpted limestone acoustic vessel
        ctx.save();
        ctx.globalAlpha = entrance;
        const plateGrad = ctx.createRadialGradient(
          plateCx + lx * activeRadius * 0.52,
          plateCy + ly * activeRadius * 0.52,
          activeRadius * 0.05,
          plateCx,
          plateCy,
          activeRadius * 1.12
        );
        plateGrad.addColorStop(0, '#F6F7F4');
        plateGrad.addColorStop(0.55, '#EAECE8');
        plateGrad.addColorStop(1, '#DBDEDA');

        ctx.beginPath();
        ctx.arc(plateCx, plateCy, activeRadius, 0, Math.PI * 2);
        ctx.fillStyle = plateGrad;
        ctx.fill();

        const rimGrad = ctx.createLinearGradient(
          plateCx + lx * activeRadius,
          plateCy + ly * activeRadius,
          plateCx - lx * activeRadius,
          plateCy - ly * activeRadius
        );
        rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
        rimGrad.addColorStop(0.48, 'rgba(26, 31, 30, 0.12)');
        rimGrad.addColorStop(1, 'rgba(26, 31, 30, 0.28)');
        ctx.strokeStyle = rimGrad;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.clip();

        // Subtle Monument Valley acoustic standing-wave surface relief wash
        const reliefSpan = activeRadius * 1.94 * zoom;
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.globalAlpha = entrance * (0.55 + energy * 0.35);
        ctx.drawImage(
          reliefCanvas,
          plateCx - reliefSpan * 0.5,
          plateCy - reliefSpan * 0.5,
          reliefSpan,
          reliefSpan
        );
        ctx.restore();

        // Recessed inner guide hairlines
        ctx.strokeStyle = 'rgba(26, 31, 30, 0.055)';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.arc(plateCx, plateCy, activeRadius * 0.34 * zoom, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(plateCx, plateCy, activeRadius * 0.68 * zoom, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(plateCx - 5, plateCy);
        ctx.lineTo(plateCx + 5, plateCy);
        ctx.moveTo(plateCx, plateCy - 5);
        ctx.lineTo(plateCx, plateCy + 5);
        ctx.strokeStyle = 'rgba(26, 31, 30, 0.16)';
        ctx.stroke();

        // E. Batched rendering of all 3,000 lush mineral sand grains (3 single path fills)
        const grainScale = activeRadius * 0.965 * zoom;
        const grainOpacityScale = entrance * (0.9 + energy * 0.1);
        const sizeScale = 0.95 + zoom * 0.08;

        const buckets = [
          'rgba(26, 31, 30, 0.42)',
          'rgba(26, 31, 30, 0.72)',
          'rgba(26, 31, 30, 0.94)',
        ];

        ctx.globalAlpha = grainOpacityScale;
        for (let b = 0; b < 3; b++) {
          ctx.fillStyle = buckets[b];
          const minTone = b === 0 ? 0 : b === 1 ? 0.58 : 0.76;
          const maxTone = b === 0 ? 0.58 : b === 1 ? 0.76 : 2.0;

          ctx.beginPath();
          for (let i = 0; i < sim.count; i++) {
            const t = sim.tone[i];
            if (t < minTone || t >= maxTone) continue;

            const gx = plateCx + sim.x[i] * grainScale;
            const gy = plateCy + sim.y[i] * grainScale;
            const s = sim.size[i] * sizeScale;
            ctx.rect(gx - s * 0.5, gy - s * 0.5, s, s);
          }
          ctx.fill();
        }

        // F. Delicate smear / touch ripple echoes
        const echoes = echoesRef.current;
        for (let i = echoes.length - 1; i >= 0; i--) {
          const e = echoes[i];
          e.radius += dt * 44;
          e.alpha -= dt * 1.45;
          if (e.alpha <= 0.01) {
            echoes.splice(i, 1);
            continue;
          }
          ctx.strokeStyle = `rgba(26, 31, 30, ${(e.alpha * 0.24).toFixed(3)})`;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
          ctx.stroke();
        }

        // G. Plate direct long-press harmonic ring
        if (plateHoldRef.current && holdPointRef.current) {
          const hp = holdPointRef.current;
          const pulse = 18 + Math.sin(now * 0.012) * 4;
          ctx.strokeStyle = 'rgba(184, 50, 39, 0.55)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(hp.x, hp.y, pulse, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = 'rgba(184, 50, 39, 0.85)';
          ctx.beginPath();
          ctx.arc(hp.x, hp.y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
        ctx.restore();

        const frameCostMs = performance.now() - frameStart;
        scheduleNext(frameCostMs);
      };

      rafId = requestAnimationFrame(renderFrame);

      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        if (timeoutId !== null) {
          window.clearTimeout(timeoutId);
        }
        ro.disconnect();
        if (holdTimerRef.current !== null) {
          window.clearTimeout(holdTimerRef.current);
        }
      };
    }, [tiltRef, audioRef]);

    const clearHoldTimer = () => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
    };

    const getLocalCoords = (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      audioRef.current?.unlock();
      callbacksRef.current.onUserActivity();

      const { x, y } = getLocalCoords(e);
      pointersRef.current.set(e.pointerId, {
        x,
        y,
        startX: x,
        startY: y,
        startTime: performance.now(),
      });

      const { cx, cy, radius } = geomRef.current;
      callbacksRef.current.onTouchParallax(
        clamp((x - cx) / Math.max(1, radius * 1.4), -1, 1),
        clamp((y - cy) / Math.max(1, radius * 1.4), -1, 1)
      );

      // Two-finger pinch initialization
      if (pointersRef.current.size === 2) {
        clearHoldTimer();
        if (plateHoldRef.current) {
          plateHoldRef.current = false;
          callbacksRef.current.onPlateHoldChange(false);
        }
        const pts = Array.from(pointersRef.current.values());
        pinchInitialDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        pinchInitialZoomRef.current = zoomSpringRef.current.target;
        return;
      }

      // Single-finger press: add subtle ripple echo & schedule long-press charge
      if (pointersRef.current.size === 1) {
        const dist = Math.hypot(x - cx, y - cy);
        if (dist <= radius * 1.06) {
          echoesRef.current.push({ x, y, radius: 6, alpha: 0.7 });
          holdPointRef.current = { x, y };
          clearHoldTimer();
          holdTimerRef.current = window.setTimeout(() => {
            if (pointersRef.current.size === 1) {
              plateHoldRef.current = true;
              triggerHaptic('medium');
              callbacksRef.current.onPlateHoldChange(true);
            }
          }, 260);
        }
      }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const prev = pointersRef.current.get(e.pointerId);
      if (!prev) return;

      const { x, y } = getLocalCoords(e);
      const dx = x - prev.x;
      const dy = y - prev.y;
      prev.x = x;
      prev.y = y;

      callbacksRef.current.onUserActivity();

      // Two-finger pinch-to-zoom with rubber-band physics
      if (pointersRef.current.size === 2 && pinchInitialDistRef.current) {
        const pts = Array.from(pointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const ratio = dist / Math.max(12, pinchInitialDistRef.current);
        const nextZoom = rubberBandClamp(pinchInitialZoomRef.current * ratio, 0.78, 1.45, 0.25);
        zoomSpringRef.current.target = nextZoom;
        callbacksRef.current.onZoomChange?.(nextZoom);
        return;
      }

      // Single-finger smear across the sand plate
      if (pointersRef.current.size === 1) {
        const totalMove = Math.hypot(x - prev.startX, y - prev.startY);
        if (totalMove > 10 && !plateHoldRef.current) {
          clearHoldTimer();
        }

        const { cx, cy, radius } = geomRef.current;
        const zoom = zoomSpringRef.current.value;
        const scale = Math.max(40, radius * 0.965 * zoom);
        const nx = (x - cx) / scale;
        const ny = (y - cy) / scale;

        callbacksRef.current.onTouchParallax(
          clamp((x - cx) / Math.max(1, radius * 1.4), -1, 1),
          clamp((y - cy) / Math.max(1, radius * 1.4), -1, 1)
        );

        const speedPx = Math.hypot(dx, dy);
        if (speedPx > 0.5) {
          const nvx = clamp((dx / scale) * 55, -8, 8);
          const nvy = clamp((dy / scale) * 55, -8, 8);
          smearRef.current = {
            x: nx,
            y: ny,
            vx: nvx,
            vy: nvy,
            radius: 0.28 / zoom,
            strength: clamp(speedPx / 12, 0.25, 1.35),
          };
          audioRef.current?.updateBrushWhisper(clamp(speedPx / 28, 0, 1));
          if (holdPointRef.current) {
            holdPointRef.current = { x, y };
          }
        }
      }
    };

    const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
      const point = pointersRef.current.get(e.pointerId);
      pointersRef.current.delete(e.pointerId);
      clearHoldTimer();

      if (plateHoldRef.current && pointersRef.current.size === 0) {
        plateHoldRef.current = false;
        holdPointRef.current = null;
        callbacksRef.current.onPlateHoldChange(false);
      }

      // Check crisp horizontal swipe gesture for preset switching
      if (point && pointersRef.current.size === 0 && pinchInitialDistRef.current === null) {
        const elapsed = performance.now() - point.startTime;
        const totalDx = point.x - point.startX;
        const totalDy = point.y - point.startY;
        if (elapsed < 260 && Math.abs(totalDx) > 58 && Math.abs(totalDx) > Math.abs(totalDy) * 2.1) {
          callbacksRef.current.onSwipePreset(totalDx < 0 ? 1 : -1);
        }
      }

      if (pointersRef.current.size < 2 && pinchInitialDistRef.current !== null) {
        pinchInitialDistRef.current = null;
        // Spring snap zoom back inside strict bounds if rubber-banded
        const clampedZoom = clamp(zoomSpringRef.current.target, 0.78, 1.45);
        zoomSpringRef.current.target = clampedZoom;
        callbacksRef.current.onZoomChange?.(clampedZoom);
        triggerHaptic('light');
      }

      if (pointersRef.current.size === 0) {
        audioRef.current?.updateBrushWhisper(0);
      }
    };

    return (
      <div
        ref={containerRef}
        data-testid="sand-plate-stage"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onContextMenu={(e) => e.preventDefault()}
        className="relative flex-1 min-h-0 w-full touch-none select-none overflow-hidden cursor-grab active:cursor-grabbing"
      >
        <canvas
          ref={canvasRef}
          data-testid="sand-plate-canvas"
          className="block w-full h-full pointer-events-none"
        />
      </div>
    );
  }
);
