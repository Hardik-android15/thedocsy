export type MemeTextAlign = 'left' | 'center' | 'right';

export interface MemeTemplate {
  id: string;
  label: string;
  bgColor: string;
  accentColor: string;
  pattern: 'grid' | 'spotlight' | 'horizon' | 'split';
}

export const MEME_TEMPLATES: MemeTemplate[] = [
  {
    id: 'slate-grid',
    label: 'Slate Grid',
    bgColor: '#1B2230',
    accentColor: '#27D7E8',
    pattern: 'grid',
  },
  {
    id: 'midnight-spot',
    label: 'Midnight Spot',
    bgColor: '#0B0D12',
    accentColor: '#755CFF',
    pattern: 'spotlight',
  },
  {
    id: 'violet-horizon',
    label: 'Violet Horizon',
    bgColor: '#261C4D',
    accentColor: '#27D7E8',
    pattern: 'horizon',
  },
  {
    id: 'ocean-split',
    label: 'Ocean Split',
    bgColor: '#0F2933',
    accentColor: '#F5F5F7',
    pattern: 'split',
  },
];

export interface MemeRenderOptions {
  image?: HTMLImageElement | null;
  template: MemeTemplate;
  topText: string;
  bottomText: string;
  fontSize: number;
  textColor: string;
  outlineColor: string;
  outlineWidth: number;
  align: MemeTextAlign;
  topOffsetPct: number; // 4..40
  bottomOffsetPct: number; // 4..40
  uppercase: boolean;
}

function wrapMemeText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawTemplateBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  template: MemeTemplate
): void {
  ctx.fillStyle = template.bgColor;
  ctx.fillRect(0, 0, width, height);

  if (template.pattern === 'grid') {
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    const step = 48;
    for (let x = step; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.strokeStyle = template.accentColor;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, width - 48, height - 48);
    ctx.globalAlpha = 1;
  } else if (template.pattern === 'spotlight') {
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.08,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.65
    );
    grad.addColorStop(0, `${template.accentColor}44`);
    grad.addColorStop(1, template.bgColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (template.pattern === 'horizon') {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#141821');
    grad.addColorStop(0.55, template.bgColor);
    grad.addColorStop(1, '#0B0D12');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = template.accentColor;
    ctx.globalAlpha = 0.16;
    ctx.fillRect(0, height * 0.5 - 2, width, 4);
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fillRect(0, height / 2, width, height / 2);
    ctx.strokeStyle = template.accentColor;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(40, height / 2);
    ctx.lineTo(width - 40, height / 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

/**
 * Renders a meme canvas with either a user-uploaded image (fit cover/contain cleanly)
 * or a built-in geometric template, plus outlined top and bottom captions.
 */
export function renderMemeCanvas(
  canvas: HTMLCanvasElement,
  options: MemeRenderOptions
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const targetWidth = options.image ? Math.min(1600, Math.max(800, options.image.naturalWidth)) : 1200;
  const targetHeight = options.image
    ? Math.round((targetWidth / options.image.naturalWidth) * options.image.naturalHeight)
    : 675;

  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
  }

  ctx.clearRect(0, 0, targetWidth, targetHeight);

  if (options.image) {
    ctx.drawImage(options.image, 0, 0, targetWidth, targetHeight);
  } else {
    drawTemplateBackground(ctx, targetWidth, targetHeight, options.template);
  }

  const scaleFactor = targetWidth / 800;
  const scaledFontSize = Math.round(options.fontSize * scaleFactor);
  const paddingX = Math.round(targetWidth * 0.06);
  const maxWidth = targetWidth - paddingX * 2;
  const lineHeight = scaledFontSize * 1.15;

  ctx.font = `900 ${scaledFontSize}px Impact, "Arial Black", "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = options.align;
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.strokeStyle = options.outlineColor;
  ctx.lineWidth = Math.max(0, options.outlineWidth * scaleFactor * 2);
  ctx.fillStyle = options.textColor;

  const x =
    options.align === 'left'
      ? paddingX
      : options.align === 'right'
        ? targetWidth - paddingX
        : targetWidth / 2;

  const drawBlock = (rawText: string, anchorY: number, fromBottom: boolean) => {
    const cleaned = options.uppercase ? rawText.trim().toUpperCase() : rawText.trim();
    if (!cleaned) return;
    const lines = wrapMemeText(ctx, cleaned, maxWidth);
    if (lines.length === 0) return;

    ctx.textBaseline = fromBottom ? 'bottom' : 'top';
    lines.forEach((line, idx) => {
      const y = fromBottom
        ? anchorY - (lines.length - 1 - idx) * lineHeight
        : anchorY + idx * lineHeight;
      if (options.outlineWidth > 0) {
        ctx.strokeText(line, x, y);
      }
      ctx.fillText(line, x, y);
    });
  };

  drawBlock(options.topText, targetHeight * (options.topOffsetPct / 100), false);
  drawBlock(
    options.bottomText,
    targetHeight * (1 - options.bottomOffsetPct / 100),
    true
  );
}

/**
 * Exports a canvas element as a PNG file download.
 */
export function exportCanvasAsPng(canvas: HTMLCanvasElement, filename: string): void {
  const link = document.createElement('a');
  link.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export interface StrokePoint {
  x: number;
  y: number;
}

export interface SignatureStroke {
  points: StrokePoint[];
  color: string;
  width: number;
}

/**
 * Redraws a smoothed signature canvas using quadratic Bezier midpoint curves.
 * Keeps background strictly transparent for PNG export.
 */
export function redrawSignatureCanvas(
  canvas: HTMLCanvasElement,
  strokes: SignatureStroke[]
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineWidth = stroke.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (stroke.points.length === 1) {
      const pt = stroke.points[0];
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(1, stroke.width / 2), 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);

    for (let i = 1; i < stroke.points.length - 1; i++) {
      const current = stroke.points[i];
      const next = stroke.points[i + 1];
      const midX = (current.x + next.x) / 2;
      const midY = (current.y + next.y) / 2;
      ctx.quadraticCurveTo(current.x, current.y, midX, midY);
    }

    const last = stroke.points[stroke.points.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }
}
