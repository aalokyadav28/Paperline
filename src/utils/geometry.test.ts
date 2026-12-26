import test from 'node:test';
import assert from 'node:assert/strict';
import {
  A4_LANDSCAPE_MM,
  A4_LANDSCAPE_PX,
  A4_PORTRAIT_MM,
  A4_PORTRAIT_PX,
  clampZoom,
  clientToPageCoords,
  computeEphemeralOpacity,
  computeFitZoom,
  computeWheelZoom,
  distanceToSegment,
  eraseStrokePartial,
  fitPageInA4Mm,
  getPageDimensions,
  isPointNearShape,
  isPointNearStroke,
  parseZoomPercent,
  resizeBoxByHandle,
  simplifyStrokePoints,
  stepZoom,
} from './geometry';

test('getPageDimensions returns exact A4 portrait and landscape sizes', () => {
  assert.deepEqual(getPageDimensions('portrait'), A4_PORTRAIT_PX);
  assert.deepEqual(getPageDimensions('landscape'), A4_LANDSCAPE_PX);
});

test('clientToPageCoords maps scaled viewport coordinates back to A4 pixels', () => {
  const coords = clientToPageCoords(
    300,
    250,
    { left: 100, top: 50, width: 397, height: 561.5 },
    794,
    1123,
  );
  assert.equal(coords.x, 400);
  assert.equal(coords.y, 400);
});

test('distanceToSegment computes perpendicular distance accurately', () => {
  assert.equal(distanceToSegment(50, 10, 0, 0, 100, 0), 10);
  assert.equal(distanceToSegment(0, 0, 0, 0, 0, 0), 0);
  assert.equal(distanceToSegment(120, 0, 0, 0, 100, 0), 20);
});

test('simplifyStrokePoints preserves endpoints and drops tiny jitter points', () => {
  const raw = [0, 0, 0.2, 0.1, 0.4, 0.3, 10, 0, 10.2, 0.2, 20, 0];
  const simplified = simplifyStrokePoints(raw, 2);
  assert.deepEqual(simplified, [0, 0, 10, 0, 20, 0]);
});

test('isPointNearStroke detects hits along stroke segments within eraser radius', () => {
  const stroke = { points: [10, 10, 100, 10, 100, 100], size: 4 };
  assert.equal(isPointNearStroke(55, 18, stroke, 12), true);
  assert.equal(isPointNearStroke(55, 55, stroke, 12), false);
});

test('isPointNearShape matches rects, stickies, and arrows accurately', () => {
  assert.equal(
    isPointNearShape(150, 150, {
      id: 's1',
      kind: 'rect',
      x: 100,
      y: 100,
      width: 100,
      height: 100,
      color: '#1A1A1A',
      strokeWidth: 2,
    }),
    true,
  );
  assert.equal(
    isPointNearShape(50, 50, {
      id: 's2',
      kind: 'arrow',
      x: 0,
      y: 50,
      width: 100,
      height: 0,
      color: '#1A1A1A',
      strokeWidth: 2,
    }),
    true,
  );
  assert.equal(
    isPointNearShape(50, 90, {
      id: 's3',
      kind: 'line',
      x: 0,
      y: 50,
      width: 100,
      height: 0,
      color: '#1A1A1A',
      strokeWidth: 2,
    }),
    false,
  );
});

test('fitPageInA4Mm fits landscape content centered onto portrait A4 and vice versa', () => {
  const fit = fitPageInA4Mm(1123, 794, 'portrait');
  assert.equal(fit.pageW, A4_PORTRAIT_MM.width);
  assert.equal(fit.pageH, A4_PORTRAIT_MM.height);
  assert.ok(fit.width <= A4_PORTRAIT_MM.width);
  assert.ok(fit.y > 0);

  const exactLandscape = fitPageInA4Mm(1123, 794, 'landscape');
  assert.equal(exactLandscape.width, A4_LANDSCAPE_MM.width);
  assert.equal(exactLandscape.height, A4_LANDSCAPE_MM.height);
});

test('clampZoom and computeFitZoom stay within 25% to 300% integer bounds', () => {
  assert.equal(clampZoom(0.1), 0.25);
  assert.equal(clampZoom(5), 3.0);
  assert.equal(clampZoom(0.746), 0.75);
  const fit = computeFitZoom(900, 700, 794, 1123, 64);
  assert.ok(fit >= 0.25 && fit <= 1.0);
  assert.equal(fit, Math.round(fit * 100) / 100);
});

test('stepZoom snaps uniformly to clean 10% increments without floating-point drift', () => {
  assert.equal(stepZoom(0.62, 1), 0.7);
  assert.equal(stepZoom(0.62, -1), 0.6);
  assert.equal(stepZoom(0.7, 1), 0.8);
  assert.equal(stepZoom(0.7, -1), 0.6);
  assert.equal(stepZoom(0.3, -1), 0.25);
  assert.equal(stepZoom(0.25, -1), 0.25);
  assert.equal(stepZoom(2.95, 1), 3.0);
  assert.equal(stepZoom(3.0, 1), 3.0);
});

test('computeWheelZoom covers smooth 1%–5% integer increments and parseZoomPercent parses typed values', () => {
  assert.equal(computeWheelZoom(0.62, -4), 0.63);
  assert.equal(computeWheelZoom(0.62, 4), 0.61);
  assert.equal(computeWheelZoom(1.0, -120), 1.05);
  assert.equal(computeWheelZoom(1.0, 120), 0.95);
  assert.equal(computeWheelZoom(0.25, 120), 0.25);
  assert.equal(computeWheelZoom(3.0, -120), 3.0);

  assert.equal(parseZoomPercent('87'), 0.87);
  assert.equal(parseZoomPercent('135%'), 1.35);
  assert.equal(parseZoomPercent('10'), 0.25);
  assert.equal(parseZoomPercent('999'), 3.0);
  assert.equal(parseZoomPercent('abc'), null);
});

test('computeEphemeralOpacity holds full opacity while drawing and fades out smoothly after release', () => {
  assert.equal(computeEphemeralOpacity(null, 5000, 1000, 800), 1);
  assert.equal(computeEphemeralOpacity(1000, 1500, 1000, 800), 1);
  const midFade = computeEphemeralOpacity(1000, 2400, 1000, 800);
  assert.ok(midFade > 0 && midFade < 1);
  assert.equal(computeEphemeralOpacity(1000, 3000, 1000, 800), 0);
});

test('eraseStrokePartial splits a straight line cleanly in the middle without deleting the whole stroke', () => {
  let next = 1;
  const stroke = {
    id: 's1',
    tool: 'pen' as const,
    color: '#1A1A1A',
    size: 2,
    opacity: 1,
    points: [0, 50, 200, 50],
  };
  const res = eraseStrokePartial(stroke, 100, 50, 20, () => `split_${next++}`);
  assert.equal(res.changed, true);
  assert.equal(res.strokes.length, 2);
  // Left segment ends near x=80, right segment begins near x=120
  const leftEnd = res.strokes[0].points[res.strokes[0].points.length - 2];
  const rightStart = res.strokes[1].points[0];
  assert.ok(leftEnd >= 79 && leftEnd <= 81);
  assert.ok(rightStart >= 119 && rightStart <= 121);
});

test('eraseStrokePartial trims ends, removes covered dots, and ignores untouched strokes', () => {
  const stroke = {
    id: 's2',
    tool: 'pen' as const,
    color: '#1A1A1A',
    size: 2,
    opacity: 1,
    points: [0, 0, 100, 0],
  };
  const untouched = eraseStrokePartial(stroke, 50, 80, 15, () => 'x');
  assert.equal(untouched.changed, false);
  assert.equal(untouched.strokes.length, 1);

  const trimmed = eraseStrokePartial(stroke, 0, 0, 25, () => 'x');
  assert.equal(trimmed.changed, true);
  assert.equal(trimmed.strokes.length, 1);
  assert.ok(trimmed.strokes[0].points[0] >= 24 && trimmed.strokes[0].points[0] <= 26);

  const dot = {
    id: 'd1',
    tool: 'pen' as const,
    color: '#1A1A1A',
    size: 2,
    opacity: 1,
    points: [50, 50],
  };
  const erasedDot = eraseStrokePartial(dot, 54, 52, 10, () => 'x');
  assert.equal(erasedDot.changed, true);
  assert.equal(erasedDot.strokes.length, 0);
});

test('resizeBoxByHandle resizes edges and corners while respecting min size and page bounds', () => {
  const orig = { x: 100, y: 100, width: 200, height: 80 };
  const se = resizeBoxByHandle(orig, 'se', 60, 40, 794, 1123);
  assert.deepEqual(se, { x: 100, y: 100, width: 260, height: 120 });

  const nw = resizeBoxByHandle(orig, 'nw', 250, 200, 794, 1123, 80, 36);
  assert.deepEqual(nw, { x: 220, y: 144, width: 80, height: 36 });

  const clampRight = resizeBoxByHandle(orig, 'e', 999, 0, 794, 1123);
  assert.equal(clampRight.x + clampRight.width, 786);

  const clampTop = resizeBoxByHandle(orig, 'n', 0, -500, 794, 1123);
  assert.equal(clampTop.y, 8);
});
