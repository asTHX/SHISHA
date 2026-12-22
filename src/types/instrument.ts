export type PresetId = 'porcelain' | 'tide' | 'vault' | 'gale';

export type HapticType = 'tick' | 'light' | 'medium' | 'heavy';

export interface HarmonicMode {
  n: number;
  m: number;
  symmetrySign: number; // +1 or -1 for Chladni superposition
  radialOrder: number; // angular petals
  radialFreq: number; // concentric rings
  radialBlend: number; // 0 = cartesian chladni, 1 = polar nodal
  phaseOffset: number;
}

export interface InstrumentPreset {
  id: PresetId;
  indexGlyph: string; // 一 二 三 四
  nameZh: string;
  nameEn: string;
  poeticLine: string;
  defaultDial: number; // 0..100
  minHz: number;
  maxHz: number;
  lightAngleDeg: number; // Monument Valley directional light angle
  damping: number;
  grainSharpness: number;
  overtoneRatio: number; // Acoustic timbre harmonic interval
  modeA: HarmonicMode;
  modeB: HarmonicMode;
  modeC: HarmonicMode;
}

export interface TiltVector {
  x: number; // -1..1 horizontal tilt
  y: number; // -1..1 vertical tilt
  source: 'gyro' | 'ambient';
}

export interface KeepsakeData {
  dataUrl: string;
  frequencyHz: number;
  harmonicRatioLabel: string;
  preset: InstrumentPreset;
  timestamp: string;
  filename: string;
}

declare global {
  interface Window {
    AndroidBridge?: {
      haptic?: (type: HapticType) => void;
    };
  }
}
