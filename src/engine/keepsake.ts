import type { InstrumentPreset, KeepsakeData } from '../types/instrument';
import type { SandSimulation } from './chladni';
import { getStaticPaperGrainCanvas } from './grainTexture';

interface RenderKeepsakeOptions {
  sim: SandSimulation;
  preset: InstrumentPreset;
  frequencyHz: number;
  harmonicRatioLabel: string;
  tiltX: number;
  tiltY: number;
  zoom: number;
}

/**
 * Generates a high-resolution 1170x2532 (9:19.5) museum-grade vertical mobile wallpaper PNG
 * directly from the live sand constellation, paper grain, and directional Monument Valley lighting.
 */
export function renderKeepsakeWallpaper(opts: RenderKeepsakeOptions): KeepsakeData {
  const W = 1170;
  const H = 2532;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  const timestamp = `${yyyy}.${mm}.${dd} · ${hh}:${min}`;
  const filename = `sable-${opts.preset.id}-${Math.round(opts.frequencyHz)}hz.png`;

  if (!ctx) {
    return {
      dataUrl: '',
      frequencyHz: opts.frequencyHz,
      harmonicRatioLabel: opts.harmonicRatioLabel,
      preset: opts.preset,
      timestamp,
      filename,
    };
  }

  // 1. Limestone mineral base canvas (#EAECE8)
  ctx.fillStyle = '#EAECE8';
  ctx.fillRect(0, 0, W, H);

  // Subtle Monument Valley architectural light wash across the paper
  const lightRad = (opts.preset.lightAngleDeg * Math.PI) / 180;
  const lx = Math.cos(lightRad) + opts.tiltX * 0.25;
  const ly = Math.sin(lightRad) + opts.tiltY * 0.25;

  const bgGrad = ctx.createLinearGradient(
    W * (0.5 - lx * 0.55),
    H * (0.35 - ly * 0.45),
    W * (0.5 + lx * 0.55),
    H * (0.7 + ly * 0.45)
  );
  bgGrad.addColorStop(0, 'rgba(248, 249, 246, 0.55)');
  bgGrad.addColorStop(0.55, 'rgba(234, 236, 232, 0)');
  bgGrad.addColorStop(1, 'rgba(26, 31, 30, 0.055)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. Sculptural acoustic sand plate geometry
  const cx = W * 0.5;
  const cy = H * 0.455;
  const plateRadius = W * 0.385;

  // Cast shadow shifted opposite to light direction
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx - lx * 26, cy - ly * 26, plateRadius * 1.01, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(26, 31, 30, 0.065)';
  ctx.filter = 'blur(34px)';
  ctx.fill();
  ctx.restore();

  // Outer engraved compass arc & fine degree ticks
  const outerRingR = plateRadius * 1.085;
  ctx.strokeStyle = 'rgba(26, 31, 30, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, outerRingR, 0, Math.PI * 2);
  ctx.stroke();

  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isCardinal = deg % 90 === 0;
    const r0 = outerRingR;
    const r1 = outerRingR + (isCardinal ? 20 : isMajor ? 12 : 6);
    ctx.strokeStyle = isCardinal
      ? 'rgba(184, 50, 39, 0.65)'
      : isMajor
        ? 'rgba(26, 31, 30, 0.28)'
        : 'rgba(26, 31, 30, 0.11)';
    ctx.lineWidth = isCardinal ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0);
    ctx.lineTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
    ctx.stroke();
  }

  // Plate limestone surface with directional bevel lighting
  const plateGrad = ctx.createRadialGradient(
    cx + lx * plateRadius * 0.42,
    cy + ly * plateRadius * 0.42,
    plateRadius * 0.08,
    cx,
    cy,
    plateRadius * 1.06
  );
  plateGrad.addColorStop(0, '#F3F4F0');
  plateGrad.addColorStop(0.62, '#EAECE8');
  plateGrad.addColorStop(1, '#DFE2DC');

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, plateRadius, 0, Math.PI * 2);
  ctx.fillStyle = plateGrad;
  ctx.fill();

  // Crisp architectural rim hairline
  ctx.strokeStyle = 'rgba(26, 31, 30, 0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Clip sand grains inside plate
  ctx.clip();

  // Subtle concentric architectural scoring lines on plate
  ctx.strokeStyle = 'rgba(26, 31, 30, 0.045)';
  ctx.lineWidth = 1.2;
  [0.33, 0.66].forEach((ratio) => {
    ctx.beginPath();
    ctx.arc(cx, cy, plateRadius * ratio, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 3. Render every live sand grain at crisp museum-poster resolution
  const { sim, zoom } = opts;
  const grainScale = plateRadius * 0.96 * zoom;
  for (let i = 0; i < sim.count; i++) {
    const gx = cx + sim.x[i] * grainScale;
    const gy = cy + sim.y[i] * grainScale;
    const radius = sim.size[i] * 2.85;
    const alpha = Math.min(0.95, sim.tone[i] * 1.02);
    ctx.fillStyle = `rgba(26, 31, 30, ${alpha.toFixed(3)})`;
    ctx.fillRect(gx - radius * 0.5, gy - radius * 0.5, radius, radius);
  }
  ctx.restore();

  // 4. Restrained museum-grade typography (Top header & Bottom colophon)
  ctx.fillStyle = '#1A1F1E';
  ctx.textAlign = 'center';

  // Top mark
  ctx.font = '500 76px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Sable', cx, 290);

  ctx.fillStyle = 'rgba(26, 31, 30, 0.58)';
  ctx.font = '400 34px "Noto Serif SC", serif';
  ctx.fillText('鸣  砂', cx, 348);

  // Small vermilion seal square (only accent on poster)
  const sealSize = 20;
  ctx.fillStyle = '#B83227';
  ctx.fillRect(cx - sealSize / 2, 392, sealSize, sealSize);

  // Bottom poetic colophon
  ctx.fillStyle = '#1A1F1E';
  ctx.font = '500 48px "Noto Serif SC", serif';
  ctx.fillText(`${opts.preset.indexGlyph} · ${opts.preset.nameZh}`, cx, H - 418);

  ctx.fillStyle = 'rgba(26, 31, 30, 0.68)';
  ctx.font = '400 34px "Noto Serif SC", serif';
  ctx.fillText(opts.preset.poeticLine, cx, H - 348);

  // Fine hairline divider
  ctx.strokeStyle = 'rgba(26, 31, 30, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - 130, H - 284);
  ctx.lineTo(cx + 130, H - 284);
  ctx.stroke();

  // Monospace precision telemetry stamp
  ctx.fillStyle = 'rgba(26, 31, 30, 0.64)';
  ctx.font = '400 28px "IBM Plex Mono", monospace';
  ctx.fillText(
    `${opts.frequencyHz.toFixed(1)} Hz  ·  ${opts.harmonicRatioLabel}  ·  ${opts.preset.nameEn}`,
    cx,
    H - 224
  );

  ctx.fillStyle = 'rgba(26, 31, 30, 0.42)';
  ctx.font = '400 24px "IBM Plex Mono", monospace';
  ctx.fillText(timestamp, cx, H - 174);

  // 5. Overlay cached static paper grain pattern cleanly across whole poster
  const grainCanvas = getStaticPaperGrainCanvas();
  if (grainCanvas) {
    const pattern = ctx.createPattern(grainCanvas, 'repeat');
    if (pattern) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  return {
    dataUrl: canvas.toDataURL('image/png'),
    frequencyHz: opts.frequencyHz,
    harmonicRatioLabel: opts.harmonicRatioLabel,
    preset: opts.preset,
    timestamp,
    filename,
  };
}
