import { jsPDF } from 'jspdf';
import type {
  EphemeralStroke,
  NotePage,
  PaperStyle,
  PdfExportOptions,
  ShapeItem,
  Stroke,
  TextBlock,
} from '../types';
import { fitPageInA4Mm, getPageDimensions, normalizeShapeBounds } from './geometry';
import { isDarkSheetColor } from './noteStore';

export function drawPaperPattern(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  style: PaperStyle,
  sheetColor = '#FFFFFF',
): void {
  const dark = isDarkSheetColor(sheetColor);
  ctx.fillStyle = sheetColor || '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  if (style === 'blank') return;

  const isLandscape = width > height;

  if (style === 'ruled') {
    const lineSpacing = isLandscape ? 30 : 32;
    const topStart = isLandscape ? 72 : 88;
    const marginX = isLandscape ? 56 : 64;

    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(27,79,156,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = topStart; y < height - 24; y += lineSpacing) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();

    ctx.strokeStyle = dark ? 'rgba(248,113,113,0.28)' : 'rgba(217,119,119,0.45)';
    ctx.beginPath();
    ctx.moveTo(marginX + 0.5, 0);
    ctx.lineTo(marginX + 0.5, height);
    ctx.stroke();
    return;
  }

  if (style === 'grid') {
    // Symmetrical square grid adjusted cleanly for both Portrait and Landscape A4
    const cell = isLandscape ? 28 : 28;
    const startX = (width % cell) / 2;
    const startY = (height % cell) / 2;

    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.11)' : 'rgba(30,41,59,0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = startX; x < width; x += cell) {
      const px = Math.round(x) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, height);
    }
    for (let y = startY; y < height; y += cell) {
      const py = Math.round(y) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(width, py);
    }
    ctx.stroke();
    return;
  }

  if (style === 'dot') {
    const gap = 24;
    const startX = (width % gap) / 2 || gap / 2;
    const startY = (height % gap) / 2 || gap / 2;
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.24)' : 'rgba(71,84,103,0.34)';
    for (let y = startY; y < height - 6; y += gap) {
      for (let x = startX; x < width - 6; x += gap) {
        ctx.beginPath();
        ctx.arc(x, y, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

export function drawStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  isDarkSheet = false,
): void {
  const pts = stroke.points;
  if (pts.length < 2) return;

  ctx.save();
  ctx.lineCap = stroke.tool === 'highlighter' ? 'butt' : 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = stroke.size;
  ctx.globalAlpha = stroke.opacity;

  if (stroke.tool === 'highlighter') {
    ctx.globalCompositeOperation = isDarkSheet ? 'screen' : 'multiply';
    if (isDarkSheet) {
      ctx.globalAlpha = Math.min(0.45, stroke.opacity);
    }
  }

  const tracePath = (offsetX = 0, offsetY = 0) => {
    ctx.beginPath();
    ctx.moveTo(pts[0] + offsetX, pts[1] + offsetY);
    if (pts.length === 2) {
      ctx.lineTo(pts[0] + offsetX + 0.1, pts[1] + offsetY + 0.1);
    } else if (pts.length === 4) {
      ctx.lineTo(pts[2] + offsetX, pts[3] + offsetY);
    } else {
      for (let i = 2; i < pts.length - 2; i += 2) {
        const xc = (pts[i] + pts[i + 2]) / 2 + offsetX;
        const yc = (pts[i + 1] + pts[i + 3]) / 2 + offsetY;
        ctx.quadraticCurveTo(pts[i] + offsetX, pts[i + 1] + offsetY, xc, yc);
      }
      ctx.lineTo(pts[pts.length - 2] + offsetX, pts[pts.length - 1] + offsetY);
    }
    ctx.stroke();
  };

  if (stroke.tool === 'sketch') {
    tracePath(0, 0);
    ctx.globalAlpha = stroke.opacity * 0.35;
    ctx.lineWidth = Math.max(1, stroke.size * 0.7);
    tracePath(0.9, 0.7);
    tracePath(-0.7, 0.6);
  } else {
    tracePath(0, 0);
  }

  ctx.restore();
}

export function drawEphemeralStroke(
  ctx: CanvasRenderingContext2D,
  stroke: EphemeralStroke,
  opacity: number,
): void {
  const pts = stroke.points;
  if (pts.length < 2 || opacity <= 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke.color;

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    if (pts.length === 2) {
      ctx.lineTo(pts[0] + 0.2, pts[1] + 0.2);
    } else {
      for (let i = 2; i < pts.length - 2; i += 2) {
        const xc = (pts[i] + pts[i + 2]) / 2;
        const yc = (pts[i + 1] + pts[i + 3]) / 2;
        ctx.quadraticCurveTo(pts[i], pts[i + 1], xc, yc);
      }
      ctx.lineTo(pts[pts.length - 2], pts[pts.length - 1]);
    }
    ctx.stroke();
  };

  // Soft outer glow like Apple Freeform / Keynote laser highlighter
  ctx.globalAlpha = opacity * 0.36;
  ctx.lineWidth = stroke.size * 2.2;
  trace();

  // Crisp inner translucent ribbon
  ctx.globalAlpha = opacity * 0.82;
  ctx.lineWidth = stroke.size * 0.75;
  trace();

  ctx.restore();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (para.length === 0) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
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
  }
  return lines;
}

export function drawShape(ctx: CanvasRenderingContext2D, shape: ShapeItem): void {
  ctx.save();
  ctx.strokeStyle = shape.color;
  ctx.lineWidth = shape.strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const b = normalizeShapeBounds(shape);

  if (shape.kind === 'rect') {
    const r = Math.min(8, b.width / 4, b.height / 4);
    ctx.beginPath();
    ctx.roundRect(b.left, b.top, b.width, b.height, r);
    if (shape.fillColor) {
      ctx.fillStyle = shape.fillColor;
      ctx.fill();
    }
    ctx.stroke();

    if (shape.label) {
      ctx.fillStyle = '#1A1A1A';
      ctx.font = '600 15px "DM Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lines = wrapLines(ctx, shape.label, Math.max(40, b.width - 20));
      const lineH = 20;
      const startY = b.top + b.height / 2 - ((lines.length - 1) * lineH) / 2;
      lines.forEach((ln, idx) => ctx.fillText(ln, b.left + b.width / 2, startY + idx * lineH));
    }
  } else if (shape.kind === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(
      b.left + b.width / 2,
      b.top + b.height / 2,
      Math.max(1, b.width / 2),
      Math.max(1, b.height / 2),
      0,
      0,
      Math.PI * 2,
    );
    if (shape.fillColor) {
      ctx.fillStyle = shape.fillColor;
      ctx.fill();
    }
    ctx.stroke();

    if (shape.label) {
      ctx.fillStyle = '#1A1A1A';
      ctx.font = '600 14px "DM Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(shape.label, b.left + b.width / 2, b.top + b.height / 2);
    }
  } else if (shape.kind === 'line') {
    ctx.beginPath();
    ctx.moveTo(shape.x, shape.y);
    ctx.lineTo(shape.x + shape.width, shape.y + shape.height);
    ctx.stroke();
  } else if (shape.kind === 'arrow') {
    const x2 = shape.x + shape.width;
    const y2 = shape.y + shape.height;
    ctx.beginPath();
    ctx.moveTo(shape.x, shape.y);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    const angle = Math.atan2(y2 - shape.y, x2 - shape.x);
    const headLen = 10 + shape.strokeWidth;
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(
      x2 - headLen * Math.cos(angle - Math.PI / 6),
      y2 - headLen * Math.sin(angle - Math.PI / 6),
    );
    ctx.moveTo(x2, y2);
    ctx.lineTo(
      x2 - headLen * Math.cos(angle + Math.PI / 6),
      y2 - headLen * Math.sin(angle + Math.PI / 6),
    );
    ctx.stroke();
  } else if (shape.kind === 'sticky') {
    ctx.shadowColor = 'rgba(0,0,0,0.08)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = shape.fillColor || '#FFF5CC';
    ctx.beginPath();
    ctx.roundRect(b.left, b.top, b.width, b.height, 4);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(26,26,26,0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (shape.label) {
      ctx.fillStyle = '#262624';
      ctx.font = '500 14px "DM Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const lines = wrapLines(ctx, shape.label, Math.max(40, b.width - 28));
      lines.forEach((ln, idx) => ctx.fillText(ln, b.left + 14, b.top + 14 + idx * 20));
    }
  }

  ctx.restore();
}

export function drawTextBlock(ctx: CanvasRenderingContext2D, block: TextBlock): void {
  if (!block.text) return;
  ctx.save();
  const weight = block.bold ? '700' : '400';
  const style = block.italic ? 'italic' : 'normal';
  ctx.font = `${style} ${weight} ${block.fontSize}px "DM Sans", sans-serif`;
  ctx.fillStyle = block.color;
  ctx.textBaseline = 'top';
  ctx.textAlign = block.align;

  const lines = wrapLines(ctx, block.text, Math.max(40, block.width));
  const lineH = Math.round(block.fontSize * 1.42);
  let anchorX = block.x;
  if (block.align === 'center') anchorX = block.x + block.width / 2;
  if (block.align === 'right') anchorX = block.x + block.width;

  lines.forEach((ln, idx) => {
    ctx.fillText(ln, anchorX, block.y + idx * lineH);
  });
  ctx.restore();
}

export function renderPageToDataUrl(
  page: NotePage,
  includePaperPattern = true,
  scale = 2,
): string {
  const { width, height } = getPageDimensions(page.layout);
  const sheetColor = page.sheetColor || '#FFFFFF';
  const isDark = isDarkSheetColor(sheetColor);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.scale(scale, scale);
  drawPaperPattern(
    ctx,
    width,
    height,
    includePaperPattern ? page.paperStyle : 'blank',
    sheetColor,
  );

  for (const shape of page.shapes) {
    drawShape(ctx, shape);
  }
  for (const stroke of page.strokes) {
    if (stroke.tool === 'highlighter') drawStroke(ctx, stroke, isDark);
  }
  for (const stroke of page.strokes) {
    if (stroke.tool !== 'highlighter') drawStroke(ctx, stroke, isDark);
  }
  if (page.bodyText.trim()) {
    drawTextBlock(ctx, {
      id: 'body_text',
      x: page.paperStyle === 'ruled' ? 84 : 56,
      y: page.paperStyle === 'ruled' ? 62 : 52,
      width: width - (page.paperStyle === 'ruled' ? 128 : 112),
      text: page.bodyText,
      fontSize: 16,
      color: isDark ? '#F2F4F7' : '#1F1F1D',
      bold: false,
      italic: false,
      align: 'left',
    });
  }
  for (const tb of page.textBlocks) {
    drawTextBlock(ctx, tb);
  }

  return canvas.toDataURL('image/png', 1.0);
}

export function exportPagesToPdf(
  pages: NotePage[],
  filename: string,
  options: PdfExportOptions,
): void {
  const selected = pages.filter((p) => options.selectedPageIds.includes(p.id));
  if (selected.length === 0) return;

  const firstOrientation =
    options.orientationMode === 'match' ? selected[0].layout : options.orientationMode;

  const pdf = new jsPDF({
    orientation: firstOrientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  selected.forEach((page, index) => {
    const targetOrientation =
      options.orientationMode === 'match' ? page.layout : options.orientationMode;
    if (index > 0) {
      pdf.addPage('a4', targetOrientation);
    }

    const src = getPageDimensions(page.layout);
    const placement = fitPageInA4Mm(src.width, src.height, targetOrientation, 0);
    const dataUrl = renderPageToDataUrl(page, options.includePaperPattern, 2);
    if (dataUrl) {
      pdf.addImage(
        dataUrl,
        'PNG',
        placement.x,
        placement.y,
        placement.width,
        placement.height,
        undefined,
        'FAST',
      );
    }
  });

  pdf.save(`${filename}.pdf`);
}
