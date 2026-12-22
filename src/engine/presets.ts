import type { HarmonicMode, InstrumentPreset, PresetId } from '../types/instrument';

export const PRESETS: InstrumentPreset[] = [
  {
    id: 'porcelain',
    indexGlyph: '一',
    nameZh: '瓷',
    nameEn: 'Porcelain',
    poeticLine: '素胎生纹，微震成花',
    defaultDial: 36,
    minHz: 144,
    maxHz: 432,
    lightAngleDeg: -42,
    damping: 0.87,
    grainSharpness: 1.0,
    overtoneRatio: 1.5, // Perfect fifth
    modeA: {
      n: 2,
      m: 3,
      symmetrySign: 1,
      radialOrder: 4,
      radialFreq: 2.0,
      radialBlend: 0.25,
      phaseOffset: 0,
    },
    modeB: {
      n: 3,
      m: 5,
      symmetrySign: -1,
      radialOrder: 6,
      radialFreq: 3.0,
      radialBlend: 0.32,
      phaseOffset: 0.4,
    },
    modeC: {
      n: 4,
      m: 7,
      symmetrySign: 1,
      radialOrder: 8,
      radialFreq: 4.0,
      radialBlend: 0.38,
      phaseOffset: 0.78,
    },
  },
  {
    id: 'tide',
    indexGlyph: '二',
    nameZh: '汐',
    nameEn: 'Tide',
    poeticLine: '潮落无声，涟漪入石',
    defaultDial: 52,
    minHz: 162,
    maxHz: 486,
    lightAngleDeg: -26,
    damping: 0.9,
    grainSharpness: 0.88,
    overtoneRatio: 1.3333, // Perfect fourth
    modeA: {
      n: 1,
      m: 4,
      symmetrySign: 1,
      radialOrder: 0,
      radialFreq: 3.2,
      radialBlend: 0.78,
      phaseOffset: 0,
    },
    modeB: {
      n: 2,
      m: 5,
      symmetrySign: 1,
      radialOrder: 3,
      radialFreq: 4.2,
      radialBlend: 0.82,
      phaseOffset: 0.5,
    },
    modeC: {
      n: 3,
      m: 6,
      symmetrySign: -1,
      radialOrder: 5,
      radialFreq: 5.5,
      radialBlend: 0.85,
      phaseOffset: 1.1,
    },
  },
  {
    id: 'vault',
    indexGlyph: '三',
    nameZh: '穹',
    nameEn: 'Vault',
    poeticLine: '石拱垂影，八方归律',
    defaultDial: 64,
    minHz: 192,
    maxHz: 528,
    lightAngleDeg: -58,
    damping: 0.85,
    grainSharpness: 1.12,
    overtoneRatio: 2.0, // Octave
    modeA: {
      n: 3,
      m: 4,
      symmetrySign: -1,
      radialOrder: 4,
      radialFreq: 2.5,
      radialBlend: 0.08,
      phaseOffset: 0,
    },
    modeB: {
      n: 4,
      m: 6,
      symmetrySign: 1,
      radialOrder: 8,
      radialFreq: 3.5,
      radialBlend: 0.12,
      phaseOffset: 0.785,
    },
    modeC: {
      n: 5,
      m: 8,
      symmetrySign: -1,
      radialOrder: 8,
      radialFreq: 4.5,
      radialBlend: 0.15,
      phaseOffset: 0.39,
    },
  },
  {
    id: 'gale',
    indexGlyph: '四',
    nameZh: '岚',
    nameEn: 'Gale',
    poeticLine: '山岚过隙，砂散犹行',
    defaultDial: 44,
    minHz: 174,
    maxHz: 464,
    lightAngleDeg: -14,
    damping: 0.92,
    grainSharpness: 0.94,
    overtoneRatio: 1.618, // Golden-ish luminous harmonic
    modeA: {
      n: 2,
      m: 4,
      symmetrySign: -1,
      radialOrder: 5,
      radialFreq: 2.8,
      radialBlend: 0.56,
      phaseOffset: 0.3,
    },
    modeB: {
      n: 3,
      m: 6,
      symmetrySign: 1,
      radialOrder: 7,
      radialFreq: 3.8,
      radialBlend: 0.62,
      phaseOffset: 0.9,
    },
    modeC: {
      n: 5,
      m: 7,
      symmetrySign: -1,
      radialOrder: 9,
      radialFreq: 4.8,
      radialBlend: 0.68,
      phaseOffset: 1.5,
    },
  },
];

export function getPresetById(id: PresetId): InstrumentPreset {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function interpolateHarmonicMode(
  preset: InstrumentPreset,
  dialValue: number
): HarmonicMode {
  const norm = clamp(dialValue / 100, 0, 1);
  if (norm <= 0.5) {
    const t = norm * 2;
    return {
      n: lerp(preset.modeA.n, preset.modeB.n, t),
      m: lerp(preset.modeA.m, preset.modeB.m, t),
      symmetrySign: lerp(preset.modeA.symmetrySign, preset.modeB.symmetrySign, t),
      radialOrder: lerp(preset.modeA.radialOrder, preset.modeB.radialOrder, t),
      radialFreq: lerp(preset.modeA.radialFreq, preset.modeB.radialFreq, t),
      radialBlend: lerp(preset.modeA.radialBlend, preset.modeB.radialBlend, t),
      phaseOffset: lerp(preset.modeA.phaseOffset, preset.modeB.phaseOffset, t),
    };
  }
  const t = (norm - 0.5) * 2;
  return {
    n: lerp(preset.modeB.n, preset.modeC.n, t),
    m: lerp(preset.modeB.m, preset.modeC.m, t),
    symmetrySign: lerp(preset.modeB.symmetrySign, preset.modeC.symmetrySign, t),
    radialOrder: lerp(preset.modeB.radialOrder, preset.modeC.radialOrder, t),
    radialFreq: lerp(preset.modeB.radialFreq, preset.modeC.radialFreq, t),
    radialBlend: lerp(preset.modeB.radialBlend, preset.modeC.radialBlend, t),
    phaseOffset: lerp(preset.modeB.phaseOffset, preset.modeC.phaseOffset, t),
  };
}

export function dialToFrequencyHz(preset: InstrumentPreset, dialValue: number): number {
  const norm = clamp(dialValue / 100, 0, 1);
  return preset.minHz + (preset.maxHz - preset.minHz) * norm;
}

export function formatHarmonicRatio(mode: HarmonicMode): string {
  const nRounded = Math.max(1, Math.round(mode.n));
  const mRounded = Math.max(1, Math.round(mode.m));
  return `${nRounded}:${mRounded}`;
}
