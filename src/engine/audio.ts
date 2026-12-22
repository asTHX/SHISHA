/**
 * Pure procedural Web Audio API synthesizer for Sable · 鸣砂.
 * Generates restrained porcelain vernier clicks, bowed harmonic resonance drones,
 * sandy finger-brush whispers, ceramic chimes, and ambient room air.
 */
export class AcousticAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Ambient soft room air bed
  private ambientGain: GainNode | null = null;

  // Bowed plate harmonic drone nodes
  private droneFundamental: OscillatorNode | null = null;
  private droneOvertone: OscillatorNode | null = null;
  private droneSub: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;

  // Finger sand-brush whisper nodes
  private brushGain: GainNode | null = null;
  private brushFilter: BiquadFilterNode | null = null;

  // Cached noise buffer for ticks, brush, and gusts
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private initialized = false;
  private disposed = false;

  public unlock(): void {
    if (this.disposed || typeof window === 'undefined') return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this.setupGraph(this.ctx);
        this.initialized = true;
      } catch {
        return;
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private setupGraph(ctx: AudioContext): void {
    const now = ctx.currentTime;

    // Master bus
    const master = ctx.createGain();
    master.gain.setValueAtTime(this.muted ? 0.0001 : 0.72, now);
    master.connect(ctx.destination);
    this.masterGain = master;

    // Generate 2-second filtered pink-ish noise buffer once
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      channel[i] = (b0 + b1 + b2 + white * 0.08) * 0.6;
    }
    this.noiseBuffer = buffer;

    // 1. Subtle ambient room-tone bed (like quiet museum stone & air)
    const ambSource = ctx.createBufferSource();
    ambSource.buffer = buffer;
    ambSource.loop = true;

    const ambFilter = ctx.createBiquadFilter();
    ambFilter.type = 'lowpass';
    ambFilter.frequency.setValueAtTime(420, now);

    const ambGain = ctx.createGain();
    ambGain.gain.setValueAtTime(0.018, now);

    ambSource.connect(ambFilter);
    ambFilter.connect(ambGain);
    ambGain.connect(master);
    ambSource.start(now);
    this.ambientGain = ambGain;

    // 2. Bowed Chladni resonance drone
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.setValueAtTime(580, now);
    droneFilter.Q.setValueAtTime(1.8, now);

    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.0001, now);

    const fund = ctx.createOscillator();
    fund.type = 'sine';
    fund.frequency.setValueAtTime(248, now);

    const over = ctx.createOscillator();
    over.type = 'triangle';
    over.frequency.setValueAtTime(372, now);
    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(0.18, now);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(124, now);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.32, now);

    fund.connect(droneFilter);
    over.connect(overGain);
    overGain.connect(droneFilter);
    sub.connect(subGain);
    subGain.connect(droneFilter);

    droneFilter.connect(droneGain);
    droneGain.connect(master);

    fund.start(now);
    over.start(now);
    sub.start(now);

    this.droneFundamental = fund;
    this.droneOvertone = over;
    this.droneSub = sub;
    this.droneFilter = droneFilter;
    this.droneGain = droneGain;

    // 3. Continuous sand-brush noise whisper (modulated by finger speed)
    const brushSource = ctx.createBufferSource();
    brushSource.buffer = buffer;
    brushSource.loop = true;

    const brushFilter = ctx.createBiquadFilter();
    brushFilter.type = 'bandpass';
    brushFilter.frequency.setValueAtTime(1650, now);
    brushFilter.Q.setValueAtTime(1.2, now);

    const brushGain = ctx.createGain();
    brushGain.gain.setValueAtTime(0.0001, now);

    brushSource.connect(brushFilter);
    brushFilter.connect(brushGain);
    brushGain.connect(master);
    brushSource.start(now);

    this.brushFilter = brushFilter;
    this.brushGain = brushGain;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.72, now, 0.04);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /**
   * Restrained mechanical vernier dial tick (porcelain + brass micro-detent).
   */
  public playVernierTick(major = false): void {
    if (this.muted || !this.initialized || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Crisp transient click oscillator
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const startFreq = major ? 1850 : 2350;
    const endFreq = major ? 620 : 880;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.016);

    const peak = major ? 0.095 : 0.052;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.0018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (major ? 0.024 : 0.017));

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  /**
   * Modulates the continuous acoustic plate resonance when holding to bow or adjusting frequency.
   */
  public updateResonance(freqHz: number, overtoneRatio: number, intensity: number): void {
    if (!this.initialized || !this.ctx || !this.droneGain) return;
    const now = this.ctx.currentTime;
    const clampedFreq = Math.max(100, Math.min(680, freqHz));
    const clampedIntensity = Math.max(0, Math.min(1, intensity));

    this.droneFundamental?.frequency.setTargetAtTime(clampedFreq, now, 0.045);
    this.droneOvertone?.frequency.setTargetAtTime(clampedFreq * overtoneRatio, now, 0.045);
    this.droneSub?.frequency.setTargetAtTime(clampedFreq * 0.5, now, 0.045);

    this.droneFilter?.frequency.setTargetAtTime(340 + clampedIntensity * 1250, now, 0.06);

    const targetGain = this.muted ? 0.0001 : 0.0001 + clampedIntensity * 0.145;
    this.droneGain.gain.setTargetAtTime(targetGain, now, 0.065);

    if (this.ambientGain) {
      this.ambientGain.gain.setTargetAtTime(
        this.muted ? 0.0001 : 0.016 + clampedIntensity * 0.014,
        now,
        0.1
      );
    }
  }

  /**
   * Subtle mineral sand whisper while dragging a finger across the plate.
   */
  public updateBrushWhisper(normalizedSpeed: number): void {
    if (!this.initialized || !this.ctx || !this.brushGain || !this.brushFilter) return;
    const now = this.ctx.currentTime;
    const level = Math.max(0, Math.min(1, normalizedSpeed));

    this.brushFilter.frequency.setTargetAtTime(1100 + level * 2200, now, 0.04);
    const targetGain = this.muted ? 0.0001 : 0.0001 + level * 0.085;
    this.brushGain.gain.setTargetAtTime(targetGain, now, 0.045);
  }

  /**
   * Gentle ceramic harmonic dyad when switching presets.
   */
  public playPresetChime(freqHz: number, overtoneRatio: number): void {
    if (this.muted || !this.initialized || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const freqs = [freqHz, freqHz * overtoneRatio];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.035);

      const amp = idx === 0 ? 0.075 : 0.042;
      gain.gain.setValueAtTime(0.0001, now + idx * 0.035);
      gain.gain.linearRampToValueAtTime(amp, now + idx * 0.035 + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.035 + 0.72);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.035);
      osc.stop(now + idx * 0.035 + 0.76);
    });
  }

  /**
   * Soft organic breath gust when scattering the sand.
   */
  public playScatterGust(): void {
    if (this.muted || !this.initialized || !this.ctx || !this.masterGain || !this.noiseBuffer) {
      return;
    }
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(1950, now + 0.16);
    filter.frequency.exponentialRampToValueAtTime(640, now + 0.45);
    filter.Q.setValueAtTime(0.9, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.52);
  }

  /**
   * Tactile twin-leaf mechanical camera shutter sound on keepsake capture.
   */
  public playShutter(): void {
    if (this.muted || !this.initialized || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    [0, 0.055].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 0 ? 1500 : 1120, now + offset);
      osc.frequency.exponentialRampToValueAtTime(340, now + offset + 0.025);

      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.09 : 0.06, now + offset + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.032);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + offset);
      osc.stop(now + offset + 0.04);
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.droneGain = null;
    this.brushGain = null;
    this.ambientGain = null;
    this.initialized = false;
  }
}
