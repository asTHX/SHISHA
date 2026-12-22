let cachedGrainDataUrl: string | null = null;
let cachedGrainCanvas: HTMLCanvasElement | null = null;

/**
 * Generates a static, tileable 256x256 fine mineral paper / analog film grain texture
 * ONCE on an offscreen canvas. Zero per-frame SVG filter or runtime noise overhead.
 */
export function getStaticPaperGrainCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedGrainCanvas) return cachedGrainCanvas;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const imageData = ctx.createImageData(size, size);
  const data = imageData.data;

  // Deterministic PRNG for consistent organic mineral speckle
  let seed = 0x51a7f3c9;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < data.length; i += 4) {
    const u = rand();
    const grain = (u + rand() - 1) * 0.5;
    if (grain < 0) {
      // Subtle Sumi mineral speck (#1A1F1E)
      data[i] = 26;
      data[i + 1] = 31;
      data[i + 2] = 30;
      data[i + 3] = Math.min(16, Math.floor(Math.abs(grain) * 28));
    } else {
      // Soft limestone chalk fiber highlight (#FAFAF8)
      data[i] = 250;
      data[i + 1] = 250;
      data[i + 2] = 248;
      data[i + 3] = Math.min(15, Math.floor(grain * 26));
    }
  }

  ctx.putImageData(imageData, 0, 0);

  // Add sparse ultra-fine cotton paper fibers
  ctx.strokeStyle = 'rgba(26, 31, 30, 0.022)';
  ctx.lineWidth = 0.5;
  for (let f = 0; f < 14; f++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const len = 4 + rand() * 9;
    const ang = rand() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    ctx.stroke();
  }

  cachedGrainCanvas = canvas;
  return canvas;
}

export function getStaticPaperGrainUrl(): string {
  if (cachedGrainDataUrl) return cachedGrainDataUrl;
  const canvas = getStaticPaperGrainCanvas();
  if (!canvas) return '';
  cachedGrainDataUrl = canvas.toDataURL('image/png');
  return cachedGrainDataUrl;
}
