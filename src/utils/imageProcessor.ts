import { ImageEffects } from '../types/calendar';

export function buildCssFilterString(effects: ImageEffects): string {
  const parts: string[] = [];
  if (effects.brightness !== 100) parts.push(`brightness(${effects.brightness}%)`);
  if (effects.contrast !== 100) parts.push(`contrast(${effects.contrast}%)`);
  if (effects.saturate !== 100) parts.push(`saturate(${effects.saturate}%)`);
  if (effects.grayscale > 0) parts.push(`grayscale(${effects.grayscale}%)`);
  if (effects.sepia > 0) parts.push(`sepia(${effects.sepia}%)`);
  if (effects.hueRotate !== 0) parts.push(`hue-rotate(${effects.hueRotate}deg)`);
  if (effects.blur > 0) parts.push(`blur(${effects.blur}px)`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

/**
 * Compresses and resizes user-uploaded images so they stay crisp for print
 * while remaining compact for Firestore cloud syncing (<300KB).
 */
export function processUploadedImage(
  file: File,
  options: { maxDim: number; preserveAlpha: boolean; quality?: number }
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, options.maxDim / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        if (options.preserveAlpha) {
          resolve(canvas.toDataURL('image/png'));
        } else {
          resolve(canvas.toDataURL('image/jpeg', options.quality ?? 0.84));
        }
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Renders a cropped, panned, zoomed, and color-graded photo onto a high-res canvas
 * matching CSS object-cover + object-position + scale(zoom) + filter.
 */
export async function renderProcessedPhotoCanvas(
  src: string,
  targetW: number,
  targetH: number,
  cropX: number,
  cropY: number,
  zoom: number,
  effects: ImageEffects,
  borderRadiusPx = 0
): Promise<HTMLCanvasElement> {
  const img = await loadImageElement(src);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(targetW));
  canvas.height = Math.max(1, Math.round(targetH));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  if (borderRadiusPx > 0) {
    const r = Math.min(borderRadiusPx, canvas.width / 2, canvas.height / 2);
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(canvas.width - r, 0);
    ctx.quadraticCurveTo(canvas.width, 0, canvas.width, r);
    ctx.lineTo(canvas.width, canvas.height - r);
    ctx.quadraticCurveTo(canvas.width, canvas.height, canvas.width - r, canvas.height);
    ctx.lineTo(r, canvas.height);
    ctx.quadraticCurveTo(0, canvas.height, 0, canvas.height - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
    ctx.clip();
  }

  ctx.filter = buildCssFilterString(effects);

  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = canvas.width / canvas.height;
  let drawW = canvas.width;
  let drawH = canvas.height;

  if (imgRatio > boxRatio) {
    drawH = canvas.height * zoom;
    drawW = drawH * imgRatio;
  } else {
    drawW = canvas.width * zoom;
    drawH = drawW / imgRatio;
  }

  const offsetX = (canvas.width - drawW) * (cropX / 100);
  const offsetY = (canvas.height - drawH) * (cropY / 100);
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

  return canvas;
}
