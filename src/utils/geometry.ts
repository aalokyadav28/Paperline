import type { PageLayout, ShapeItem, Stroke } from '../types';

/** Exact A4 dimensions at 96 DPI (210mm x 297mm) */
export const A4_PORTRAIT_PX = { width: 794, height: 1123 } as const;
export const A4_LANDSCAPE_PX = { width: 1123, height: 794 } as const;

export const A4_PORTRAIT_MM = { width: 210, height: 297 } as const;
export const A4_LANDSCAPE_MM = { width: 297, height: 210 } as const;

export function getPageDimensions(layout: PageLayout): { width: number; height: number } {
  return layout === 'landscape' ? { ...A4_LANDSCAPE_PX } : { ...A4_PORTRAIT_PX };
}

export function getA4MmDimensions(layout: PageLayout): { width: number; height: number } {
  return layout === 'landscape' ? { ...A4_LANDSCAPE_MM } : { ...A4_PORTRAIT_MM };
}

export function clientToPageCoords(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  pageWidth: number,
  pageHeight: number,
): { x: number; y: number } {
  if (rect.width <= 0 || rect.height <= 0) {
    return { x: 0, y: 0 };
  }
  const scaleX = pageWidth / rect.width;
  const scaleY = pageHeight / rect.height;
  return {
    x: roundCoord((clientX - rect.left) * scaleX),
    y: roundCoord((clientY - rect.top) * scaleY),
  };
}

export function roundCoord(val: number): number {
  return Math.round(val * 10) / 10;
}

export function distanceBetween(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function distanceToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return Math.hypot(px - x1, py - y1);
  }
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return Math.hypot(px - projX, py - projY);
}

export function simplifyStrokePoints(points: number[], minDistance = 1.6): number[] {
  if (points.length <= 4) {
    return points.slice();
  }
  const out: number[] = [roundCoord(points[0]), roundCoord(points[1])];
  let lastX = points[0];
  let lastY = points[1];

  for (let i = 2; i < points.length - 2; i += 2) {
    const x = points[i];
    const y = points[i + 1];
    if (distanceBetween(lastX, lastY, x, y) >= minDistance) {
      out.push(roundCoord(x), roundCoord(y));
      lastX = x;
      lastY = y;
    }
  }

  out.push(roundCoord(points[points.length - 2]), roundCoord(points[points.length - 1]));
  return out;
}

export function isPointNearStroke(
  px: number,
  py: number,
  stroke: Pick<Stroke, 'points' | 'size'>,
  eraserRadius = 14,
): boolean {
  const pts = stroke.points;
  const hitThreshold = eraserRadius + stroke.size * 0.5;
  if (pts.length < 2) {
    return false;
  }
  if (pts.length === 2) {
    return distanceBetween(px, py, pts[0], pts[1]) <= hitThreshold;
  }
  for (let i = 0; i < pts.length - 2; i += 2) {
    if (distanceToSegment(px, py, pts[i], pts[i + 1], pts[i + 2], pts[i + 3]) <= hitThreshold) {
      return true;
    }
  }
  return false;
}

export function normalizeShapeBounds(shape: ShapeItem): {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
} {
  const left = Math.min(shape.x, shape.x + shape.width);
  const right = Math.max(shape.x, shape.x + shape.width);
  const top = Math.min(shape.y, shape.y + shape.height);
  const bottom = Math.max(shape.y, shape.y + shape.height);
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
  };
}

export function isPointNearShape(
  px: number,
  py: number,
  shape: ShapeItem,
  tolerance = 10,
): boolean {
  if (shape.kind === 'line' || shape.kind === 'arrow') {
    return (
      distanceToSegment(
        px,
        py,
        shape.x,
        shape.y,
        shape.x + shape.width,
        shape.y + shape.height,
      ) <=
      tolerance + shape.strokeWidth * 0.5
    );
  }
  const b = normalizeShapeBounds(shape);
  if (shape.kind === 'sticky') {
    return (
      px >= b.left - tolerance &&
      px <= b.right + tolerance &&
      py >= b.top - tolerance &&
      py <= b.bottom + tolerance
    );
  }
  // For hollow rect / ellipse allow clicking either inside or near border
  return (
    px >= b.left - tolerance &&
    px <= b.right + tolerance &&
    py >= b.top - tolerance &&
    py <= b.bottom + tolerance
  );
}

/**
 * Computes centered fit rectangle when placing a source page (portrait or landscape)
 * onto a target A4 PDF orientation page.
 */
export function fitPageInA4Mm(
  srcWidth: number,
  srcHeight: number,
  targetOrientation: PageLayout,
  marginMm = 0,
): { x: number; y: number; width: number; height: number; pageW: number; pageH: number } {
  const { width: pageW, height: pageH } = getA4MmDimensions(targetOrientation);
  const availW = Math.max(10, pageW - marginMm * 2);
  const availH = Math.max(10, pageH - marginMm * 2);
  const scale = Math.min(availW / srcWidth, availH / srcHeight);
  const width = roundCoord(srcWidth * scale);
  const height = roundCoord(srcHeight * scale);
  const x = roundCoord((pageW - width) / 2);
  const y = roundCoord((pageH - height) / 2);
  return { x, y, width, height, pageW, pageH };
}

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 3.0;
export const ZOOM_STEP_PERCENT = 10;
export const PDF_ZOOM_PRESETS = [25, 50, 75, 100, 125, 150, 200, 250, 300] as const;

/** Clamps zoom to 25%–300% rounded strictly to whole integer percentage points. */
export function clampZoom(zoom: number): number {
  const pct = Math.round(zoom * 100);
  const clamped = Math.max(Math.round(MIN_ZOOM * 100), Math.min(Math.round(MAX_ZOOM * 100), pct));
  return clamped / 100;
}

/**
 * Steps zoom uniformly onto clean multiples of stepPercent (default 10%).
 * Example: 62% -> up 70%, down 60%; 70% -> up 80%, down 60%.
 */
export function stepZoom(
  currentZoom: number,
  direction: 1 | -1,
  stepPercent = ZOOM_STEP_PERCENT,
): number {
  const currentPct = Math.round(currentZoom * 100);
  const step = Math.max(1, Math.round(stepPercent));
  let nextPct: number;
  if (direction > 0) {
    nextPct =
      currentPct % step === 0
        ? currentPct + step
        : Math.ceil(currentPct / step) * step;
  } else {
    nextPct =
      currentPct % step === 0
        ? currentPct - step
        : Math.floor(currentPct / step) * step;
  }
  return clampZoom(nextPct / 100);
}

/**
 * Smoothly adjusts zoom for Ctrl/Cmd + wheel or trackpad pinch gestures
 * in crisp integer percentage steps (1%–5% per event depending on delta magnitude).
 */
export function computeWheelZoom(currentZoom: number, deltaY: number): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) {
    return clampZoom(currentZoom);
  }
  const direction = deltaY < 0 ? 1 : -1;
  const magnitude = Math.abs(deltaY);
  // Trackpad pinch emits small deltas (~1–15) -> smooth 1% ticks;
  // discrete mouse wheels emit larger deltas (~50–120) -> crisp 5% ticks.
  const stepPct = Math.max(1, Math.min(5, Math.round(magnitude / 20)));
  const currentPct = Math.round(currentZoom * 100);
  return clampZoom((currentPct + direction * stepPct) / 100);
}

/** Parses a user-entered zoom string like "85" or "125%" into a clamped decimal zoom factor. */
export function parseZoomPercent(raw: string): number | null {
  const cleaned = raw.trim().replace(/%$/, '').trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return null;
  return clampZoom(parsed / 100);
}

export function computeFitZoom(
  containerWidth: number,
  containerHeight: number,
  pageWidth: number,
  pageHeight: number,
  paddingPx = 48,
): number {
  if (containerWidth <= 0 || containerHeight <= 0) {
    return 1;
  }
  const scaleW = Math.max(80, containerWidth - paddingPx) / pageWidth;
  const scaleH = Math.max(80, containerHeight - paddingPx) / pageHeight;
  // Floor to whole percent so Fit never clips slightly past the desk edge
  const floored = Math.floor(Math.min(scaleW, scaleH, 1.0) * 100) / 100;
  return clampZoom(floored);
}

/**
 * Computes opacity (0..1) for an Apple-style temporary highlighter/laser stroke.
 * Holds at full visibility during holdMs, then eases out over fadeMs.
 */
export function computeEphemeralOpacity(
  releasedAt: number | null,
  nowMs: number,
  holdMs = 1100,
  fadeMs = 800,
): number {
  if (releasedAt === null) return 1;
  const elapsed = nowMs - releasedAt;
  if (elapsed <= holdMs) return 1;
  const fadeProgress = (elapsed - holdMs) / Math.max(1, fadeMs);
  if (fadeProgress >= 1) return 0;
  return Math.round((1 - fadeProgress * fadeProgress) * 1000) / 1000;
}

/**
 * Classical partial eraser: carves out ONLY the parts of a stroke inside
 * circle (cx, cy, radius), splitting strokes into clean sub-strokes at the
 * exact circle-segment intersection points.
 */
export function eraseStrokePartial(
  stroke: Stroke,
  cx: number,
  cy: number,
  radius: number,
  createId: () => string,
): { strokes: Stroke[]; changed: boolean } {
  const pts = stroke.points;
  if (pts.length < 2) {
    return { strokes: [], changed: true };
  }

  // Account slightly for stroke width while keeping visual ring honest
  const r = Math.max(2, radius + Math.min(4, stroke.size * 0.15));
  const rSq = r * r;

  // Single dot stroke
  if (pts.length === 2) {
    const dx = pts[0] - cx;
    const dy = pts[1] - cy;
    if (dx * dx + dy * dy <= rSq) {
      return { strokes: [], changed: true };
    }
    return { strokes: [stroke], changed: false };
  }

  // Fast bounding-box reject
  let minX = pts[0];
  let maxX = pts[0];
  let minY = pts[1];
  let maxY = pts[1];
  for (let i = 2; i < pts.length; i += 2) {
    const x = pts[i];
    const y = pts[i + 1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (cx + r < minX || cx - r > maxX || cy + r < minY || cy - r > maxY) {
    return { strokes: [stroke], changed: false };
  }

  let changed = false;
  const polylines: number[][] = [];
  let current: number[] = [];

  const pushPoint = (x: number, y: number) => {
    const rx = roundCoord(x);
    const ry = roundCoord(y);
    const len = current.length;
    if (len >= 2) {
      if (Math.hypot(rx - current[len - 2], ry - current[len - 1]) < 0.2) {
        return;
      }
    }
    current.push(rx, ry);
  };

  const flush = () => {
    if (current.length >= 4) {
      polylines.push(current);
    } else if (current.length === 2) {
      // Keep tiny dot remnant only if it is definitely outside the eraser
      const dx = current[0] - cx;
      const dy = current[1] - cy;
      if (dx * dx + dy * dy > rSq) {
        polylines.push(current);
      }
    }
    current = [];
  };

  for (let i = 0; i < pts.length - 2; i += 2) {
    const x1 = pts[i];
    const y1 = pts[i + 1];
    const x2 = pts[i + 2];
    const y2 = pts[i + 3];

    const dx = x2 - x1;
    const dy = y2 - y1;
    const fx = x1 - cx;
    const fy = y1 - cy;

    const a = dx * dx + dy * dy;
    const d1Sq = fx * fx + fy * fy;
    const d2Sq = (x2 - cx) * (x2 - cx) + (y2 - cy) * (y2 - cy);

    if (a < 1e-6) {
      if (d1Sq <= rSq) {
        changed = true;
        flush();
      } else {
        pushPoint(x1, y1);
      }
      continue;
    }

    const b = 2 * (fx * dx + fy * dy);
    const c = d1Sq - rSq;
    const disc = b * b - 4 * a * c;

    if (disc <= 0) {
      if (d1Sq <= rSq && d2Sq <= rSq) {
        changed = true;
        flush();
      } else {
        pushPoint(x1, y1);
        pushPoint(x2, y2);
      }
      continue;
    }

    const sqrtDisc = Math.sqrt(disc);
    const t1 = (-b - sqrtDisc) / (2 * a);
    const t2 = (-b + sqrtDisc) / (2 * a);
    const inT = Math.max(0, t1);
    const outT = Math.min(1, t2);

    if (outT <= inT + 1e-4) {
      // Completely outside segment (or just grazing outside)
      pushPoint(x1, y1);
      pushPoint(x2, y2);
      continue;
    }

    changed = true;
    if (inT > 1e-4) {
      pushPoint(x1, y1);
      pushPoint(x1 + dx * inT, y1 + dy * inT);
      flush();
    } else {
      flush();
    }

    if (outT < 1 - 1e-4) {
      pushPoint(x1 + dx * outT, y1 + dy * outT);
      pushPoint(x2, y2);
    }
  }

  flush();

  if (!changed) {
    return { strokes: [stroke], changed: false };
  }

  const nextStrokes: Stroke[] = polylines.map((points, idx) => ({
    ...stroke,
    id: idx === 0 ? stroke.id : createId(),
    points,
  }));
  return { strokes: nextStrokes, changed: true };
}

export type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

/**
 * Computes resized rectangle coordinates for an 8-handle MS Paint-style box,
 * enforcing minimum width/height and keeping the box neatly inside page bounds.
 */
export function resizeBoxByHandle(
  orig: { x: number; y: number; width: number; height: number },
  handle: ResizeHandle,
  dx: number,
  dy: number,
  pageWidth: number,
  pageHeight: number,
  minWidth = 80,
  minHeight = 36,
): { x: number; y: number; width: number; height: number } {
  let left = orig.x;
  let top = orig.y;
  let right = orig.x + orig.width;
  let bottom = orig.y + orig.height;

  if (handle.includes('e')) {
    right = Math.min(pageWidth - 8, Math.max(left + minWidth, right + dx));
  }
  if (handle.includes('w')) {
    left = Math.max(8, Math.min(right - minWidth, left + dx));
  }
  if (handle.includes('s')) {
    bottom = Math.min(pageHeight - 8, Math.max(top + minHeight, bottom + dy));
  }
  if (handle.includes('n')) {
    top = Math.max(8, Math.min(bottom - minHeight, top + dy));
  }

  return {
    x: roundCoord(left),
    y: roundCoord(top),
    width: roundCoord(right - left),
    height: roundCoord(bottom - top),
  };
}

