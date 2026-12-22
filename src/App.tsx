import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeepsakeData, PresetId, TiltVector } from './types/instrument';
import {
  PRESETS,
  clamp,
  dialToFrequencyHz,
  formatHarmonicRatio,
  getPresetById,
  interpolateHarmonicMode,
} from './engine/presets';
import { AcousticAudioEngine } from './engine/audio';
import { getStaticPaperGrainUrl } from './engine/grainTexture';
import { triggerHaptic } from './utils/haptics';
import { SandPlateCanvas, type SandPlateHandle } from './components/SandPlateCanvas';
import { VernierDial } from './components/VernierDial';
import { ResonateButton } from './components/ResonateButton';
import { KeepsakeSheet } from './components/KeepsakeSheet';
import { CaptureIcon, ScatterIcon, SoundIcon, TiltIcon } from './components/Icons';

const IMMERSIVE_IDLE_MS = 11000;

export default function App() {
  const autostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [presetId, setPresetId] = useState<PresetId>('porcelain');
  const [dialValue, setDialValue] = useState<number>(PRESETS[0].defaultDial);
  const [muted, setMuted] = useState<boolean>(false);
  const [gyroEnabled, setGyroEnabled] = useState<boolean>(false);
  const [buttonHolding, setButtonHolding] = useState<boolean>(false);
  const [plateHolding, setPlateHolding] = useState<boolean>(false);
  const [immersive, setImmersive] = useState<boolean>(false);
  const [keepsake, setKeepsake] = useState<KeepsakeData | null>(null);
  const [shutterFlash, setShutterFlash] = useState<boolean>(false);
  const [grainUrl, setGrainUrl] = useState<string>('');

  const plateRef = useRef<SandPlateHandle | null>(null);
  const audioRef = useRef<AcousticAudioEngine | null>(null);
  const idleTimerRef = useRef<number | null>(null);

  // Live tilt vector (gyroscope when active, else smooth ambient breathing + touch parallax)
  const tiltRef = useRef<TiltVector>({ x: 0, y: 0, source: 'ambient' });
  const touchParallaxRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const hasRealGyroRef = useRef<boolean>(false);

  const activePreset = useMemo(() => getPresetById(presetId), [presetId]);
  const activePresetIndex = useMemo(
    () => Math.max(0, PRESETS.findIndex((p) => p.id === presetId)),
    [presetId]
  );

  const frequencyHz = useMemo(
    () => dialToFrequencyHz(activePreset, dialValue),
    [activePreset, dialValue]
  );

  const harmonicRatio = useMemo(
    () => formatHarmonicRatio(interpolateHarmonicMode(activePreset, dialValue)),
    [activePreset, dialValue]
  );

  const isResonating = buttonHolding || plateHolding;

  // Generate static paper grain texture ONCE at mount
  useEffect(() => {
    setGrainUrl(getStaticPaperGrainUrl());
  }, []);

  // Initialize & dispose Web Audio engine cleanly
  useEffect(() => {
    const engine = new AcousticAudioEngine();
    audioRef.current = engine;
    return () => {
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

  // Reset idle immersion timer on any interaction
  const registerUserActivity = useCallback(() => {
    setImmersive(false);
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
    }
    idleTimerRef.current = window.setTimeout(() => {
      setImmersive(true);
    }, IMMERSIVE_IDLE_MS);
  }, []);

  // Keep UI awake while holding or viewing keepsake
  useEffect(() => {
    if (isResonating || keepsake) {
      setImmersive(false);
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
      return;
    }
    registerUserActivity();
    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
    };
  }, [isResonating, keepsake, registerUserActivity]);

  // Ambient breathing & touch parallax fallback + DeviceOrientation listener
  useEffect(() => {
    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (event.gamma === null || event.beta === null) return;
      hasRealGyroRef.current = true;
      setGyroEnabled(true);
      const gx = clamp(event.gamma / 32, -1, 1);
      const gy = clamp((event.beta - 45) / 36, -1, 1);
      tiltRef.current.x = tiltRef.current.x * 0.82 + gx * 0.18;
      tiltRef.current.y = tiltRef.current.y * 0.82 + gy * 0.18;
      tiltRef.current.source = 'gyro';
    };

    window.addEventListener('deviceorientation', handleOrientation, true);

    const timerId = window.setInterval(() => {
      if (!hasRealGyroRef.current) {
        const t = performance.now() * 0.00048;
        const targetX = Math.sin(t) * 0.24 + touchParallaxRef.current.x * 0.42;
        const targetY = Math.cos(t * 0.78) * 0.2 + touchParallaxRef.current.y * 0.42;
        tiltRef.current.x += (targetX - tiltRef.current.x) * 0.14;
        tiltRef.current.y += (targetY - tiltRef.current.y) * 0.14;
        tiltRef.current.source = 'ambient';
        touchParallaxRef.current.x *= 0.94;
        touchParallaxRef.current.y *= 0.94;
      }
    }, 50);

    return () => {
      window.clearInterval(timerId);
      window.removeEventListener('deviceorientation', handleOrientation, true);
    };
  }, []);

  const handleTouchParallax = useCallback((nx: number, ny: number) => {
    touchParallaxRef.current.x = nx;
    touchParallaxRef.current.y = ny;
  }, []);

  const handleSelectPreset = useCallback(
    (nextId: PresetId) => {
      audioRef.current?.unlock();
      registerUserActivity();
      if (nextId === presetId) {
        plateRef.current?.pulseResonance();
        triggerHaptic('light');
        return;
      }
      const nextPreset = getPresetById(nextId);
      setPresetId(nextId);
      setDialValue(nextPreset.defaultDial);
      triggerHaptic('medium');
      const nextFreq = dialToFrequencyHz(nextPreset, nextPreset.defaultDial);
      audioRef.current?.playPresetChime(nextFreq, nextPreset.overtoneRatio);
    },
    [presetId, registerUserActivity]
  );

  const handleSwipePreset = useCallback(
    (direction: -1 | 1) => {
      const idx = PRESETS.findIndex((p) => p.id === presetId);
      const nextIdx = (idx + direction + PRESETS.length) % PRESETS.length;
      handleSelectPreset(PRESETS[nextIdx].id);
    },
    [presetId, handleSelectPreset]
  );

  const handleToggleMute = () => {
    audioRef.current?.unlock();
    registerUserActivity();
    const nextMuted = !muted;
    setMuted(nextMuted);
    audioRef.current?.setMuted(nextMuted);
    triggerHaptic('light');
  };

  const handleRequestGyro = async () => {
    audioRef.current?.unlock();
    registerUserActivity();
    triggerHaptic('light');

    const DeviceOrientationWithPerm = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    if (typeof DeviceOrientationWithPerm?.requestPermission === 'function') {
      try {
        const res = await DeviceOrientationWithPerm.requestPermission();
        if (res === 'granted') {
          setGyroEnabled(true);
          return;
        }
      } catch {
        // Fall through to gentle tilt pulse
      }
    }

    // On devices without explicit permission or desktop preview, toggle enhanced tilt breathing & give visual ripple
    setGyroEnabled((prev) => {
      const next = !prev;
      if (next) {
        touchParallaxRef.current = { x: 0.72, y: -0.45 };
      } else {
        touchParallaxRef.current = { x: 0, y: 0 };
      }
      return next;
    });
  };

  const handleScatter = () => {
    audioRef.current?.unlock();
    registerUserActivity();
    plateRef.current?.scatter();
    audioRef.current?.playScatterGust();
    triggerHaptic('medium');
  };

  const handleCapture = () => {
    audioRef.current?.unlock();
    registerUserActivity();
    triggerHaptic('heavy');
    audioRef.current?.playShutter();

    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 180);

    const artifact = plateRef.current?.captureKeepsake();
    if (artifact) {
      setKeepsake(artifact);
    }
  };

  const handleWakeFromImmersive = () => {
    if (immersive) {
      registerUserActivity();
    }
  };

  return (
    <div
      className="w-full h-[100dvh] flex items-center justify-center overflow-hidden select-none touch-none"
      onPointerDown={handleWakeFromImmersive}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/*
        Mobile (<521px): fills 100vw x 100dvh edge-to-edge.
        Desktop (>=521px): renders centered 390x844 refined mobile frame with soft shadow & subtle rounded bezel.
      */}
      <main
        data-testid="sable-app"
        data-preset={presetId}
        data-frequency={frequencyHz.toFixed(1)}
        data-immersive={immersive ? 'true' : 'false'}
        data-resonating={isResonating ? 'true' : 'false'}
        className="relative w-full h-full min-[521px]:w-[390px] min-[521px]:h-[min(844px,calc(100dvh-28px))] min-[521px]:max-w-[calc(100vw-32px)] min-[521px]:rounded-[42px] min-[521px]:border min-[521px]:border-[#1A1F1E]/12 min-[521px]:shadow-[0_28px_80px_rgba(26,31,30,0.16),0_2px_10px_rgba(26,31,30,0.06)] bg-[#EAECE8] flex flex-col overflow-hidden"
      >
        {/* Static Offscreen-Canvas Paper / Film Grain Overlay (Zero per-frame filter cost) */}
        {grainUrl && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 opacity-50"
            style={{
              backgroundImage: `url(${grainUrl})`,
              backgroundRepeat: 'repeat',
              backgroundSize: '256px 256px',
            }}
          />
        )}

        {/* Brief shutter veil on keepsake capture */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 bg-[#F8F9F6] transition-opacity duration-200"
          style={{ opacity: shutterFlash ? 0.65 : 0 }}
        />

        {/* TOP BAR (Safe Area, fades gently in immersive stillness) */}
        <header
          className="relative z-10 flex items-center justify-between px-6 safe-pt pb-1 transition-opacity duration-700"
          style={{ opacity: immersive ? 0.14 : 1 }}
        >
          <div className="flex items-baseline gap-2.5">
            <h1 className="font-serif-poetic text-[24px] font-medium tracking-[0.02em] leading-none text-[#1A1F1E]">
              Sable
            </h1>
            <span className="font-serif-poetic text-[13px] tracking-[0.22em] text-[#1A1F1E]/52">
              鸣砂
            </span>
          </div>

          <div className="flex items-center gap-0.5 -mr-2">
            <button
              type="button"
              onClick={handleRequestGyro}
              aria-label={gyroEnabled ? '倾角光影已开启' : '开启倾角光影'}
              aria-pressed={gyroEnabled}
              data-testid="gyro-toggle"
              className={`min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors duration-200 active:scale-90 cursor-pointer ${
                gyroEnabled ? 'text-[#B83227]' : 'text-[#1A1F1E]/60'
              }`}
            >
              <TiltIcon active={gyroEnabled} className="w-[19px] h-[19px]" />
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? '开启声音' : '静音'}
              aria-pressed={muted}
              data-testid="mute-toggle"
              className={`min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors duration-200 active:scale-90 cursor-pointer ${
                muted ? 'text-[#1A1F1E]/35' : 'text-[#1A1F1E]/75'
              }`}
            >
              <SoundIcon muted={muted} className="w-[19px] h-[19px]" />
            </button>
          </div>
        </header>

        {/* UPPER 67%: REAL-TIME ACOUSTIC CHLADNI SAND PLATE */}
        <section className="relative z-10 flex-1 min-h-0 flex flex-col">
          <SandPlateCanvas
            ref={plateRef}
            preset={activePreset}
            dialValue={dialValue}
            externalHold={buttonHolding}
            tiltRef={tiltRef}
            audioRef={audioRef}
            autostart={autostart}
            paused={Boolean(keepsake)}
            onSwipePreset={handleSwipePreset}
            onUserActivity={registerUserActivity}
            onPlateHoldChange={setPlateHolding}
            onTouchParallax={handleTouchParallax}
          />

          {/* Poetic Whisper Subtitle nestled gracefully beneath the acoustic plate */}
          <div
            className="pointer-events-none flex flex-col items-center pb-2 -mt-3 transition-opacity duration-700"
            style={{ opacity: immersive ? 0.25 : 0.72 }}
          >
            <p className="font-serif-poetic text-[13px] tracking-[0.16em] text-[#1A1F1E]/78">
              {activePreset.poeticLine}
            </p>
          </div>
        </section>

        {/* LOWER 33%: ONE-HANDED THUMB CONTROL DECK */}
        <section
          aria-label="单手操控区"
          className="relative z-10 shrink-0 flex flex-col justify-end pt-1 safe-pb transition-opacity duration-700"
          style={{ opacity: immersive ? 0.14 : 1 }}
        >
          {/* 1. Precision Vernier Frequency Dial */}
          <VernierDial
            value={dialValue}
            frequencyHz={frequencyHz}
            harmonicRatio={harmonicRatio}
            audioRef={audioRef}
            onChange={(val) => setDialValue(val)}
            onUserActivity={registerUserActivity}
          />

          {/* 2. Primary Thumb Action Trio: Scatter · Hold-to-Resonate · Capture */}
          <div className="flex items-center justify-between px-9 mt-3 mb-4">
            <button
              type="button"
              onClick={handleScatter}
              aria-label="拂砂重聚"
              data-testid="scatter-button"
              className="flex flex-col items-center justify-center min-w-[48px] min-h-[48px] text-[#1A1F1E]/68 active:scale-90 transition-transform cursor-pointer"
            >
              <ScatterIcon className="w-[21px] h-[21px]" />
              <span className="font-serif-poetic text-[11px] tracking-[0.12em] text-[#1A1F1E]/55 mt-1">
                拂砂
              </span>
            </button>

            <div className="flex flex-col items-center">
              <ResonateButton
                holding={isResonating}
                onHoldChange={setButtonHolding}
                onPulse={() => plateRef.current?.pulseResonance()}
                onUnlockAudio={() => audioRef.current?.unlock()}
                onUserActivity={registerUserActivity}
              />
              <span className="font-serif-poetic text-[10px] tracking-[0.16em] text-[#1A1F1E]/46 mt-1.5">
                {isResonating ? '共鸣中' : '长按共鸣'}
              </span>
            </div>

            <button
              type="button"
              onClick={handleCapture}
              aria-label="定格留念"
              data-testid="capture-button"
              className="flex flex-col items-center justify-center min-w-[48px] min-h-[48px] text-[#1A1F1E]/68 active:scale-90 transition-transform cursor-pointer"
            >
              <CaptureIcon className="w-[21px] h-[21px]" />
              <span className="font-serif-poetic text-[11px] tracking-[0.12em] text-[#1A1F1E]/55 mt-1">
                定格
              </span>
            </button>
          </div>

          {/* 3. Four Minimalist Harmonic Material Presets (Spring Sliding Hairline Indicator) */}
          <div
            role="radiogroup"
            aria-label="器物音律预设"
            className="relative mx-6 pt-2 border-t border-[#1A1F1E]/10"
          >
            {/* Spring-curved sliding vermilion accent hairline */}
            <div
              aria-hidden="true"
              className="absolute top-[-1px] left-0 w-1/4 flex justify-center pointer-events-none"
              style={{
                transform: `translate3d(${activePresetIndex * 100}%, 0, 0)`,
                transition: 'transform 460ms cubic-bezier(0.22, 1.12, 0.36, 1)',
              }}
            >
              <div className="w-7 h-[1.75px] bg-[#B83227]" />
            </div>

            <div className="grid grid-cols-4">
              {PRESETS.map((p) => {
                const selected = p.id === presetId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={`${p.nameZh} ${p.nameEn}`}
                    data-testid={`preset-${p.id}`}
                    onClick={() => handleSelectPreset(p.id)}
                    className={`min-h-[44px] flex items-center justify-center gap-1 whitespace-nowrap transition-colors duration-200 active:scale-95 cursor-pointer ${
                      selected ? 'text-[#1A1F1E]' : 'text-[#1A1F1E]/42'
                    }`}
                  >
                    <span className="font-serif-poetic text-[13px] tracking-[0.06em]">
                      {p.indexGlyph}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`text-[10px] ${
                        selected ? 'text-[#B83227]' : 'text-[#1A1F1E]/25'
                      }`}
                    >
                      ·
                    </span>
                    <span className="font-serif-poetic text-[14px] font-medium">
                      {p.nameZh}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* KEEPSAKE WALLPAPER PREVIEW & DOWNLOAD SHEET */}
        <KeepsakeSheet keepsake={keepsake} onClose={() => setKeepsake(null)} />
      </main>
    </div>
  );
}
