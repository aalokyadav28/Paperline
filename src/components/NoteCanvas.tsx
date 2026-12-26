import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  GripHorizontal,
  Italic,
  Minus,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  EphemeralStroke,
  NotePage,
  SelectedItem,
  ShapeItem,
  Stroke,
  TextBlock,
  ToolMode,
  ToolSettings,
} from '../types';
import {
  drawEphemeralStroke,
  drawPaperPattern,
  drawShape,
  drawStroke,
} from '../utils/canvasRenderer';
import {
  clientToPageCoords,
  computeEphemeralOpacity,
  eraseStrokePartial,
  getPageDimensions,
  isPointNearShape,
  isPointNearStroke,
  normalizeShapeBounds,
  resizeBoxByHandle,
  simplifyStrokePoints,
  type ResizeHandle,
} from '../utils/geometry';
import { isDarkSheetColor, makeId } from '../utils/noteStore';

const TEXT_QUICK_COLORS = [
  { label: 'Charcoal', value: '#1A1A1A' },
  { label: 'Ink Blue', value: '#1B4F9C' },
  { label: 'Crimson', value: '#B42318' },
  { label: 'Forest', value: '#1E6B45' },
  { label: 'Chalk White', value: '#F2F4F7' },
] as const;

const RESIZE_HANDLES: {
  id: ResizeHandle;
  className: string;
  cursor: string;
}[] = [
  { id: 'nw', className: '-left-[5px] -top-[5px]', cursor: 'cursor-nwse-resize' },
  { id: 'n', className: 'left-1/2 -top-[5px] -translate-x-1/2', cursor: 'cursor-ns-resize' },
  { id: 'ne', className: '-right-[5px] -top-[5px]', cursor: 'cursor-nesw-resize' },
  { id: 'e', className: '-right-[5px] top-1/2 -translate-y-1/2', cursor: 'cursor-ew-resize' },
  { id: 'se', className: '-bottom-[5px] -right-[5px]', cursor: 'cursor-nwse-resize' },
  { id: 's', className: '-bottom-[5px] left-1/2 -translate-x-1/2', cursor: 'cursor-ns-resize' },
  { id: 'sw', className: '-bottom-[5px] -left-[5px]', cursor: 'cursor-nesw-resize' },
  { id: 'w', className: '-left-[5px] top-1/2 -translate-y-1/2', cursor: 'cursor-ew-resize' },
];

interface NoteCanvasProps {
  page: NotePage;
  pageNumber: number;
  totalPages: number;
  isActivePage: boolean;
  onActivatePage: () => void;
  zoom: number;
  tool: ToolMode;
  settings: ToolSettings;
  onUpdateSettings?: (partial: Partial<ToolSettings>) => void;
  onStartDraw?: () => void;
  onCommitPage: (updater: (prev: NotePage) => NotePage) => void;
  onUpdatePageSilent: (updater: (prev: NotePage) => NotePage) => void;
  registerRef?: (el: HTMLDivElement | null) => void;
}

export function NoteCanvas({
  page,
  pageNumber,
  totalPages,
  isActivePage,
  onActivatePage,
  zoom,
  tool,
  settings,
  onUpdateSettings,
  onStartDraw,
  onCommitPage,
  onUpdatePageSilent,
  registerRef,
}: NoteCanvasProps) {
  const { width, height } = getPageDimensions(page.layout);
  const sheetColor = page.sheetColor || '#FFFFFF';
  const darkSheet = isDarkSheetColor(sheetColor);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ephemeralCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const activeTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const textBoxRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const ephemeralStrokesRef = useRef<EphemeralStroke[]>([]);
  const rafRef = useRef<number | null>(null);

  const [activeStroke, setActiveStroke] = useState<Stroke | null>(null);
  const [draftShape, setDraftShape] = useState<ShapeItem | null>(null);
  const [draftTextRect, setDraftTextRect] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [selectedItem, setSelectedItem] = useState<SelectedItem | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [editingShapeId, setEditingShapeId] = useState<string | null>(null);
  const [pointerDot, setPointerDot] = useState<{ x: number; y: number } | null>(null);
  const [hoveringTextBox, setHoveringTextBox] = useState(false);

  const isDrawingRef = useRef(false);
  const isLaserDrawingRef = useRef(false);
  const activeLaserIdRef = useRef<string | null>(null);
  const shapeOriginRef = useRef<{ x: number; y: number } | null>(null);
  const textBoxOriginRef = useRef<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{
    type: 'text' | 'shape';
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const resizeRef = useRef<{
    id: string;
    handle: ResizeHandle;
    startX: number;
    startY: number;
    orig: { x: number; y: number; width: number; height: number };
  } | null>(null);
  const erasedDuringDragRef = useRef(false);
  const lastEraserPosRef = useRef<{ x: number; y: number } | null>(null);
  const pageRef = useRef(page);
  pageRef.current = page;

  const finishEditingText = useCallback(
    (idToFinish: string | null) => {
      if (!idToFinish) return;
      const target = pageRef.current.textBlocks.find((tb) => tb.id === idToFinish);
      setEditingTextId(null);
      if (target && !target.text.trim()) {
        onUpdatePageSilent((prev) => ({
          ...prev,
          textBlocks: prev.textBlocks.filter((tb) => tb.id !== idToFinish),
        }));
        setSelectedItem((cur) =>
          cur?.type === 'text' && cur.id === idToFinish ? null : cur,
        );
      }
    },
    [onUpdatePageSilent],
  );

  // Reliably focus textarea when entering edit mode (prevents instant click-blur bug)
  useEffect(() => {
    if (!editingTextId) return;
    const raf = requestAnimationFrame(() => {
      const el = activeTextareaRef.current;
      if (el) {
        el.focus();
        const end = el.value.length;
        try {
          el.setSelectionRange(end, end);
        } catch {
          // ignore non-selectable states
        }
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [editingTextId]);

  // Cleanup animation loop on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  // Clear selection when page changes
  useEffect(() => {
    setSelectedItem(null);
    setEditingTextId(null);
    setEditingShapeId(null);
    setDraftTextRect(null);
    textBoxOriginRef.current = null;
  }, [page.id]);

  // Global window pointer handlers for smooth MS Paint-style resizing & dragging
  // even when pointer moves past the text box edge or zoom canvas bounds
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const surface = surfaceRef.current;
      if (!surface) return;
      const coords = clientToPageCoords(
        e.clientX,
        e.clientY,
        surface.getBoundingClientRect(),
        width,
        height,
      );

      if (resizeRef.current) {
        const rz = resizeRef.current;
        const nextBox = resizeBoxByHandle(
          rz.orig,
          rz.handle,
          coords.x - rz.startX,
          coords.y - rz.startY,
          width,
          height,
          80,
          36,
        );
        onUpdatePageSilent((prev) => ({
          ...prev,
          textBlocks: prev.textBlocks.map((tb) =>
            tb.id === rz.id
              ? {
                  ...tb,
                  x: nextBox.x,
                  y: nextBox.y,
                  width: nextBox.width,
                  height: nextBox.height,
                }
              : tb,
          ),
          updatedAt: new Date().toISOString(),
        }));
        return;
      }

      if (dragRef.current?.type === 'text') {
        const drag = dragRef.current;
        const dx = coords.x - drag.startX;
        const dy = coords.y - drag.startY;
        if (Math.hypot(dx, dy) > 2) drag.moved = true;
        if (drag.moved) {
          const target = pageRef.current.textBlocks.find((tb) => tb.id === drag.id);
          const boxW = target?.width ?? 120;
          const boxH = target?.height ?? 44;
          const nx = Math.max(8, Math.min(width - Math.min(boxW, width - 16) - 8, drag.origX + dx));
          const ny = Math.max(8, Math.min(height - Math.min(boxH, height - 16) - 8, drag.origY + dy));
          onUpdatePageSilent((prev) => ({
            ...prev,
            textBlocks: prev.textBlocks.map((tb) =>
              tb.id === drag.id ? { ...tb, x: nx, y: ny } : tb,
            ),
            updatedAt: new Date().toISOString(),
          }));
        }
      }
    };

    const onUp = () => {
      if (resizeRef.current) {
        resizeRef.current = null;
      }
      if (dragRef.current?.type === 'text') {
        dragRef.current = null;
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [width, height, onUpdatePageSilent]);

  // Render crisp high-DPI persistent canvas layers
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPaperPattern(ctx, width, height, page.paperStyle, sheetColor);

    for (const shape of page.shapes) {
      drawShape(ctx, shape);
    }
    if (draftShape) {
      drawShape(ctx, draftShape);
    }
    for (const st of page.strokes) {
      if (st.tool === 'highlighter') drawStroke(ctx, st, darkSheet);
    }
    if (activeStroke && activeStroke.tool === 'highlighter') {
      drawStroke(ctx, activeStroke, darkSheet);
    }
    for (const st of page.strokes) {
      if (st.tool !== 'highlighter') drawStroke(ctx, st, darkSheet);
    }
    if (activeStroke && activeStroke.tool !== 'highlighter') {
      drawStroke(ctx, activeStroke, darkSheet);
    }
  }, [
    page.layout,
    page.paperStyle,
    page.shapes,
    page.strokes,
    sheetColor,
    darkSheet,
    activeStroke,
    draftShape,
    width,
    height,
  ]);

  // Lightweight RAF loop for fading Apple-style temporary highlighter strokes
  const startEphemeralLoop = () => {
    if (rafRef.current !== null) return;

    const tick = () => {
      const canvas = ephemeralCanvasRef.current;
      if (!canvas) {
        rafRef.current = null;
        return;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafRef.current = null;
        return;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const now = performance.now();
      const alive: EphemeralStroke[] = [];
      for (const st of ephemeralStrokesRef.current) {
        const opacity = computeEphemeralOpacity(st.releasedAt, now, 1100, 800);
        if (opacity > 0.01) {
          drawEphemeralStroke(ctx, st, opacity);
          alive.push(st);
        }
      }
      ephemeralStrokesRef.current = alive;

      if (alive.length > 0) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const applyEraserSweep = (
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    commitOnFirst: boolean,
  ) => {
    const r = settings.eraserRadius;
    const dist = Math.hypot(toX - fromX, toY - fromY);
    const stepLen = Math.max(3, r * 0.4);
    const steps = Math.max(1, Math.ceil(dist / stepLen));

    const samples: { x: number; y: number }[] = [];
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      samples.push({ x: fromX + (toX - fromX) * t, y: fromY + (toY - fromY) * t });
    }
    if (dist === 0) {
      samples[0] = { x: toX, y: toY };
    }

    if (settings.eraserMode === 'object') {
      const hitStrokeIds = new Set<string>();
      const hitShapeIds = new Set<string>();
      for (const s of samples) {
        for (const st of page.strokes) {
          if (isPointNearStroke(s.x, s.y, st, r)) hitStrokeIds.add(st.id);
        }
        for (const sh of page.shapes) {
          if (isPointNearShape(s.x, s.y, sh, Math.max(6, r * 0.5))) hitShapeIds.add(sh.id);
        }
      }
      if (hitStrokeIds.size === 0 && hitShapeIds.size === 0) return;

      const updater = (prev: NotePage): NotePage => ({
        ...prev,
        strokes: prev.strokes.filter((st) => !hitStrokeIds.has(st.id)),
        shapes: prev.shapes.filter((sh) => !hitShapeIds.has(sh.id)),
        updatedAt: new Date().toISOString(),
      });

      if (commitOnFirst && !erasedDuringDragRef.current) {
        erasedDuringDragRef.current = true;
        onCommitPage(updater);
      } else {
        onUpdatePageSilent(updater);
      }
      return;
    }

    // Classical partial carving eraser: only erases the touched portion of strokes
    let anyChanged = false;
    let workingStrokes = page.strokes;

    for (const sample of samples) {
      const nextList: Stroke[] = [];
      for (const st of workingStrokes) {
        const res = eraseStrokePartial(st, sample.x, sample.y, r, () => makeId('st'));
        if (res.changed) anyChanged = true;
        for (const piece of res.strokes) nextList.push(piece);
      }
      workingStrokes = nextList;
    }

    if (!anyChanged) return;

    const finalStrokes = workingStrokes;
    const updater = (prev: NotePage): NotePage => ({
      ...prev,
      strokes: finalStrokes,
      updatedAt: new Date().toISOString(),
    });

    if (commitOnFirst && !erasedDuringDragRef.current) {
      erasedDuringDragRef.current = true;
      onCommitPage(updater);
    } else {
      onUpdatePageSilent(updater);
    }
  };

  const getCoords = (e: React.PointerEvent) => {
    const surface = surfaceRef.current;
    if (!surface) return { x: 0, y: 0 };
    return clientToPageCoords(e.clientX, e.clientY, surface.getBoundingClientRect(), width, height);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    onActivatePage();
    onStartDraw?.();

    // Prevent browser default canvas mousedown focus-steal so MS Paint text boxes keep focus
    if (tool === 'text') {
      e.preventDefault();
    }

    if (editingTextId) {
      finishEditingText(editingTextId);
    }
    setSelectedItem(null);
    setEditingShapeId(null);

    const { x, y } = getCoords(e);
    setPointerDot({ x, y });

    if (tool === 'laser') {
      e.currentTarget.setPointerCapture(e.pointerId);
      isLaserDrawingRef.current = true;
      const id = makeId('las');
      activeLaserIdRef.current = id;
      ephemeralStrokesRef.current = [
        ...ephemeralStrokesRef.current,
        {
          id,
          color: settings.laserColor,
          size: settings.laserSize,
          points: [x, y],
          releasedAt: null,
        },
      ];
      startEphemeralLoop();
      return;
    }

    if (tool === 'pen' || tool === 'sketch' || tool === 'highlighter') {
      e.currentTarget.setPointerCapture(e.pointerId);
      isDrawingRef.current = true;
      const stroke: Stroke = {
        id: makeId('st'),
        tool,
        color:
          tool === 'pen'
            ? settings.penColor
            : tool === 'sketch'
              ? settings.sketchColor
              : settings.highlighterColor,
        size:
          tool === 'pen'
            ? settings.penSize
            : tool === 'sketch'
              ? settings.sketchSize
              : settings.highlighterSize,
        opacity: tool === 'pen' ? 0.96 : tool === 'sketch' ? 0.78 : 0.42,
        points: [x, y],
      };
      setActiveStroke(stroke);
      return;
    }

    if (tool === 'eraser') {
      e.currentTarget.setPointerCapture(e.pointerId);
      isDrawingRef.current = true;
      erasedDuringDragRef.current = false;
      lastEraserPosRef.current = { x, y };
      applyEraserSweep(x, y, x, y, true);
      return;
    }

    if (tool === 'shape') {
      e.currentTarget.setPointerCapture(e.pointerId);
      isDrawingRef.current = true;
      shapeOriginRef.current = { x, y };
      const fill =
        settings.shapeKind === 'sticky'
          ? '#FFF5CC'
          : settings.shapeKind === 'rect' || settings.shapeKind === 'ellipse'
            ? darkSheet
              ? 'rgba(255,255,255,0.08)'
              : 'rgba(255,255,255,0.72)'
            : undefined;
      setDraftShape({
        id: makeId('sh'),
        kind: settings.shapeKind,
        x,
        y,
        width: 0,
        height: 0,
        color: settings.shapeKind === 'sticky' ? '#C4841D' : settings.shapeColor,
        fillColor: fill,
        strokeWidth: settings.shapeStrokeWidth,
        label: settings.shapeKind === 'sticky' ? '' : undefined,
      });
      return;
    }

    if (tool === 'text') {
      e.currentTarget.setPointerCapture(e.pointerId);
      isDrawingRef.current = true;
      textBoxOriginRef.current = { x, y };
      setDraftTextRect({ x, y, width: 0, height: 0 });
      return;
    }

    if (tool === 'select') {
      const hitShape = [...page.shapes].reverse().find((sh) => isPointNearShape(x, y, sh, 8));
      if (hitShape) {
        setSelectedItem({ type: 'shape', id: hitShape.id });
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
          type: 'shape',
          id: hitShape.id,
          startX: x,
          startY: y,
          origX: hitShape.x,
          origY: hitShape.y,
          moved: false,
        };
      }
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getCoords(e);
    setPointerDot({ x, y });

    if (isLaserDrawingRef.current && activeLaserIdRef.current) {
      const id = activeLaserIdRef.current;
      ephemeralStrokesRef.current = ephemeralStrokesRef.current.map((st) => {
        if (st.id !== id) return st;
        const pts = st.points;
        const lastX = pts[pts.length - 2];
        const lastY = pts[pts.length - 1];
        if (Math.hypot(x - lastX, y - lastY) < 1.5) return st;
        return { ...st, points: [...pts, x, y] };
      });
      startEphemeralLoop();
      return;
    }

    if (dragRef.current && dragRef.current.type === 'shape') {
      const drag = dragRef.current;
      const dx = x - drag.startX;
      const dy = y - drag.startY;
      if (Math.hypot(dx, dy) > 2) drag.moved = true;
      if (drag.moved) {
        onUpdatePageSilent((prev) => ({
          ...prev,
          shapes: prev.shapes.map((sh) =>
            sh.id === drag.id ? { ...sh, x: drag.origX + dx, y: drag.origY + dy } : sh,
          ),
        }));
      }
      return;
    }

    if (!isDrawingRef.current) return;

    if (tool === 'pen' || tool === 'sketch' || tool === 'highlighter') {
      setActiveStroke((prev) => {
        if (!prev) return prev;
        const pts = prev.points;
        const lastX = pts[pts.length - 2];
        const lastY = pts[pts.length - 1];
        if (Math.hypot(x - lastX, y - lastY) < 1.2) return prev;
        return { ...prev, points: [...pts, x, y] };
      });
      return;
    }

    if (tool === 'eraser') {
      const prev = lastEraserPosRef.current ?? { x, y };
      lastEraserPosRef.current = { x, y };
      applyEraserSweep(prev.x, prev.y, x, y, !erasedDuringDragRef.current);
      return;
    }

    if (tool === 'text' && textBoxOriginRef.current) {
      const origin = textBoxOriginRef.current;
      const left = Math.max(8, Math.min(origin.x, x));
      const top = Math.max(8, Math.min(origin.y, y));
      const right = Math.min(width - 8, Math.max(origin.x, x));
      const bottom = Math.min(height - 8, Math.max(origin.y, y));
      setDraftTextRect({
        x: left,
        y: top,
        width: right - left,
        height: bottom - top,
      });
      return;
    }

    if (tool === 'shape' && shapeOriginRef.current) {
      const origin = shapeOriginRef.current;
      setDraftShape((prev) =>
        prev
          ? {
              ...prev,
              width: x - origin.x,
              height: y - origin.y,
            }
          : prev,
      );
    }
  };

  const handleCanvasPointerUp = () => {
    if (isLaserDrawingRef.current && activeLaserIdRef.current) {
      const id = activeLaserIdRef.current;
      const releasedAt = performance.now();
      ephemeralStrokesRef.current = ephemeralStrokesRef.current.map((st) =>
        st.id === id ? { ...st, releasedAt } : st,
      );
      isLaserDrawingRef.current = false;
      activeLaserIdRef.current = null;
      startEphemeralLoop();
      return;
    }

    if (dragRef.current && dragRef.current.type === 'shape') {
      dragRef.current = null;
      return;
    }

    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastEraserPosRef.current = null;

    if (activeStroke) {
      const simplified = simplifyStrokePoints(activeStroke.points, 1.5);
      const finished: Stroke = { ...activeStroke, points: simplified };
      setActiveStroke(null);
      onCommitPage((prev) => ({
        ...prev,
        strokes: [...prev.strokes, finished],
        updatedAt: new Date().toISOString(),
      }));
      return;
    }

    if (tool === 'text' && textBoxOriginRef.current) {
      const origin = textBoxOriginRef.current;
      const rect = draftTextRect;
      textBoxOriginRef.current = null;
      setDraftTextRect(null);

      const isDragged = rect && rect.width >= 36 && rect.height >= 24;
      const defaultW = Math.min(280, width - 32);
      const defaultH = Math.max(76, Math.round(settings.textFontSize * 4));
      const boxX = isDragged
        ? Math.max(8, Math.min(rect.x, width - Math.max(80, rect.width) - 8))
        : Math.max(16, Math.min(origin.x, width - defaultW - 16));
      const boxY = isDragged
        ? Math.max(8, Math.min(rect.y, height - Math.max(36, rect.height) - 8))
        : Math.max(16, Math.min(origin.y - 12, height - defaultH - 16));
      const boxW = isDragged
        ? Math.max(80, Math.min(rect.width, width - boxX - 8))
        : defaultW;
      const boxH = isDragged
        ? Math.max(36, Math.min(rect.height, height - boxY - 8))
        : defaultH;

      const id = makeId('tb');
      const newBlock: TextBlock = {
        id,
        x: Math.round(boxX),
        y: Math.round(boxY),
        width: Math.round(boxW),
        height: Math.round(boxH),
        text: '',
        fontSize: settings.textFontSize,
        color: darkSheet && settings.textColor === '#1A1A1A' ? '#F2F4F7' : settings.textColor,
        bold: settings.textBold,
        italic: settings.textItalic,
        align: 'left',
      };

      onCommitPage((prev) => ({
        ...prev,
        textBlocks: [...prev.textBlocks, newBlock],
        updatedAt: new Date().toISOString(),
      }));
      setSelectedItem({ type: 'text', id });
      setEditingTextId(id);
      return;
    }

    if (draftShape) {
      const isTiny = Math.abs(draftShape.width) < 12 && Math.abs(draftShape.height) < 12;
      const finalShape: ShapeItem = isTiny
        ? {
            ...draftShape,
            width:
              draftShape.kind === 'sticky'
                ? 200
                : draftShape.kind === 'line' || draftShape.kind === 'arrow'
                  ? 120
                  : 140,
            height:
              draftShape.kind === 'sticky'
                ? 140
                : draftShape.kind === 'line' || draftShape.kind === 'arrow'
                  ? 0
                  : 74,
          }
        : draftShape;
      setDraftShape(null);
      shapeOriginRef.current = null;
      onCommitPage((prev) => ({
        ...prev,
        shapes: [...prev.shapes, finalShape],
        updatedAt: new Date().toISOString(),
      }));
      if (finalShape.kind === 'sticky') {
        setSelectedItem({ type: 'shape', id: finalShape.id });
        setEditingShapeId(finalShape.id);
      }
    }
  };

  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const surface = surfaceRef.current;
    if (!surface) return;
    const { x, y } = clientToPageCoords(
      e.clientX,
      e.clientY,
      surface.getBoundingClientRect(),
      width,
      height,
    );
    const hitShape = [...page.shapes].reverse().find((sh) => isPointNearShape(x, y, sh, 8));
    if (
      hitShape &&
      (hitShape.kind === 'rect' || hitShape.kind === 'ellipse' || hitShape.kind === 'sticky')
    ) {
      setSelectedItem({ type: 'shape', id: hitShape.id });
      setEditingShapeId(hitShape.id);
    }
  };

  const handleTextPointerDown = (e: React.PointerEvent, block: TextBlock) => {
    onActivatePage();
    if (tool === 'eraser') {
      e.stopPropagation();
      onCommitPage((prev) => ({
        ...prev,
        textBlocks: prev.textBlocks.filter((tb) => tb.id !== block.id),
        updatedAt: new Date().toISOString(),
      }));
      return;
    }
    if (editingTextId === block.id) {
      e.stopPropagation();
      return;
    }
    if (tool === 'text') {
      e.stopPropagation();
      e.preventDefault();
      if (editingTextId && editingTextId !== block.id) {
        finishEditingText(editingTextId);
      }
      setSelectedItem({ type: 'text', id: block.id });
      setEditingTextId(block.id);
      return;
    }
    if (tool === 'select') {
      e.stopPropagation();
      if (editingTextId && editingTextId !== block.id) {
        finishEditingText(editingTextId);
      }
      setSelectedItem({ type: 'text', id: block.id });
      const { x, y } = getCoords(e);
      dragRef.current = {
        type: 'text',
        id: block.id,
        startX: x,
        startY: y,
        origX: block.x,
        origY: block.y,
        moved: false,
      };
    }
  };

  const startTextMove = (e: React.PointerEvent, block: TextBlock) => {
    e.stopPropagation();
    e.preventDefault();
    onActivatePage();
    const { x, y } = getCoords(e);
    dragRef.current = {
      type: 'text',
      id: block.id,
      startX: x,
      startY: y,
      origX: block.x,
      origY: block.y,
      moved: false,
    };
  };

  const startTextResize = (
    e: React.PointerEvent,
    block: TextBlock,
    handle: ResizeHandle,
  ) => {
    e.stopPropagation();
    e.preventDefault();
    onActivatePage();
    const { x, y } = getCoords(e);
    const el = textBoxRefs.current.get(block.id);
    const measuredH = el ? Math.round(el.offsetHeight) : 48;
    resizeRef.current = {
      id: block.id,
      handle,
      startX: x,
      startY: y,
      orig: {
        x: block.x,
        y: block.y,
        width: block.width,
        height: Math.max(block.height ?? 0, measuredH, 36),
      },
    };
  };

  const updateTextBlock = (id: string, partial: Partial<TextBlock>) => {
    onUpdatePageSilent((prev) => ({
      ...prev,
      textBlocks: prev.textBlocks.map((tb) =>
        tb.id === id ? { ...tb, ...partial } : tb,
      ),
      updatedAt: new Date().toISOString(),
    }));
  };

  const deleteSelected = () => {
    if (!selectedItem) return;
    if (selectedItem.type === 'text') {
      onCommitPage((prev) => ({
        ...prev,
        textBlocks: prev.textBlocks.filter((tb) => tb.id !== selectedItem.id),
        updatedAt: new Date().toISOString(),
      }));
    } else {
      onCommitPage((prev) => ({
        ...prev,
        shapes: prev.shapes.filter((sh) => sh.id !== selectedItem.id),
        updatedAt: new Date().toISOString(),
      }));
    }
    setSelectedItem(null);
    setEditingTextId(null);
    setEditingShapeId(null);
  };

  // Visual circle dot pointer styling on sheet
  const getDotStyle = () => {
    if (tool === 'eraser') {
      const r = settings.eraserRadius;
      return {
        size: r * 2,
        borderColor: darkSheet ? 'rgba(255,255,255,0.85)' : '#1B4F9C',
        bg: darkSheet ? 'rgba(255,255,255,0.10)' : 'rgba(27,79,156,0.08)',
        borderWidth: 1.5,
      };
    }
    if (tool === 'laser') {
      const d = Math.max(12, settings.laserSize * 1.4);
      return {
        size: d,
        borderColor: settings.laserColor,
        bg: `${settings.laserColor}55`,
        borderWidth: 2,
      };
    }
    if (tool === 'highlighter') {
      const d = Math.max(14, settings.highlighterSize * 0.9);
      return {
        size: d,
        borderColor: darkSheet ? 'rgba(255,255,255,0.6)' : 'rgba(26,26,26,0.4)',
        bg: `${settings.highlighterColor}99`,
        borderWidth: 1.25,
      };
    }
    if (tool === 'pen' || tool === 'sketch') {
      const d = Math.max(10, (tool === 'pen' ? settings.penSize : settings.sketchSize) * 2.4);
      const color = tool === 'pen' ? settings.penColor : settings.sketchColor;
      return {
        size: d,
        borderColor: darkSheet ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.95)',
        bg: color,
        borderWidth: 1.5,
      };
    }
    return {
      size: 10,
      borderColor: darkSheet ? '#FFFFFF' : '#1A1A1A',
      bg: darkSheet ? 'rgba(255,255,255,0.4)' : 'rgba(27,79,156,0.28)',
      borderWidth: 1.5,
    };
  };

  const scaledW = Math.round(width * zoom);
  const scaledH = Math.round(height * zoom);
  const selectedShapeObj =
    selectedItem?.type === 'shape'
      ? page.shapes.find((s) => s.id === selectedItem.id) ?? null
      : null;

  const dot = getDotStyle();

  return (
    <div
      ref={registerRef}
      data-page-id={page.id}
      data-page-index={pageNumber - 1}
      className="flex flex-col items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setSelectedItem(null);
          setEditingTextId(null);
          setEditingShapeId(null);
        }
      }}
    >
      {/* Subtle document page label */}
      <div
        className="mb-1.5 flex items-center justify-between px-0.5 text-[11px] font-mono-num text-[#666662]"
        style={{ width: `${scaledW}px` }}
      >
        <span className={isActivePage ? 'font-medium text-[#1B4F9C]' : ''}>
          Page {pageNumber} of {totalPages}
        </span>
        <span>{page.layout === 'landscape' ? 'A4 Landscape' : 'A4 Portrait'}</span>
      </div>

      {/* Scaled A4 wrapper */}
      <div
        className="relative shrink-0"
        style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
      >
        <div
          ref={surfaceRef}
          data-testid="a4-paper-sheet"
          data-layout={page.layout}
          data-paper={page.paperStyle}
          data-sheet-color={sheetColor}
          data-strokes={page.strokes.length}
          data-shapes={page.shapes.length}
          data-text-blocks={page.textBlocks.length}
          className={`relative origin-top-left overflow-hidden transition-shadow ${
            isActivePage
              ? 'shadow-[0_4px_18px_rgba(15,23,42,0.11),0_0_0_1px_rgba(27,79,156,0.28)]'
              : 'shadow-[0_2px_10px_rgba(15,23,42,0.08),0_0_0_1px_rgba(15,23,42,0.08)]'
          }`}
          style={{
            width: `${width}px`,
            height: `${height}px`,
            backgroundColor: sheetColor,
            transform: `scale(${zoom})`,
          }}
        >
          {/* Persistent drawing canvas */}
          <canvas
            ref={canvasRef}
            data-testid="note-canvas"
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerLeave={() => setPointerDot(null)}
            onDoubleClick={handleCanvasDoubleClick}
            className="absolute inset-0 h-full w-full touch-none cursor-none"
            style={{ width: `${width}px`, height: `${height}px` }}
          />

          {/* Ephemeral Apple-style temporary highlighter overlay canvas */}
          <canvas
            ref={ephemeralCanvasRef}
            data-testid="laser-canvas"
            className="pointer-events-none absolute inset-0 h-full w-full"
            style={{ width: `${width}px`, height: `${height}px` }}
          />

          {/* Crisp circle-dot mouse pointer on sheet */}
          {pointerDot &&
            editingShapeId === null &&
            !hoveringTextBox &&
            !draftTextRect && (
              <div
                data-testid="sheet-circle-cursor"
                aria-hidden="true"
                className="pointer-events-none absolute z-30 flex items-center justify-center rounded-full shadow-[0_0_0_1px_rgba(0,0,0,0.25)]"
                style={{
                  width: `${dot.size}px`,
                  height: `${dot.size}px`,
                  left: `${pointerDot.x - dot.size / 2}px`,
                  top: `${pointerDot.y - dot.size / 2}px`,
                  backgroundColor: dot.bg,
                  border: `${dot.borderWidth}px solid ${dot.borderColor}`,
                }}
              >
                {tool === 'text' && (
                  <span
                    className="pointer-events-none absolute left-full top-1/2 ml-1.5 -translate-y-1/2 whitespace-nowrap rounded border border-dashed border-[#1B4F9C]/70 bg-white/95 px-1 py-0.5 font-mono-num text-[9px] font-semibold leading-none text-[#1B4F9C] shadow-xs"
                  >
                    T
                  </span>
                )}
              </div>
            )}

          {/* Live MS Paint-style dashed preview box while dragging out a text box */}
          {draftTextRect && (
            <div
              data-testid="draft-text-box-preview"
              className="pointer-events-none absolute z-20 border-[1.5px] border-dashed border-[#1B4F9C] bg-[#1B4F9C]/[0.04]"
              style={{
                left: `${draftTextRect.x}px`,
                top: `${draftTextRect.y}px`,
                width: `${Math.max(4, draftTextRect.width)}px`,
                height: `${Math.max(4, draftTextRect.height)}px`,
              }}
            />
          )}

          {/* Selected shape outline & inline delete/label editor */}
          {selectedShapeObj && (() => {
            const b = normalizeShapeBounds(selectedShapeObj);
            return (
              <div
                className="pointer-events-none absolute border border-dashed border-[#1B4F9C]"
                style={{
                  left: `${b.left - 4}px`,
                  top: `${b.top - 4}px`,
                  width: `${Math.max(24, b.width + 8)}px`,
                  height: `${Math.max(24, b.height + 8)}px`,
                }}
              >
                <button
                  type="button"
                  onClick={deleteSelected}
                  aria-label="Delete selected shape"
                  className="pointer-events-auto absolute -right-3 -top-3 flex h-6 w-6 items-center justify-center rounded-full border border-[#E3E3DF] bg-white text-[#B42318] shadow-sm hover:bg-[#FEE4E2]"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
                {editingShapeId === selectedShapeObj.id && (
                  <textarea
                    autoFocus
                    value={selectedShapeObj.label ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      onUpdatePageSilent((prev) => ({
                        ...prev,
                        shapes: prev.shapes.map((sh) =>
                          sh.id === selectedShapeObj.id ? { ...sh, label: val } : sh,
                        ),
                      }));
                    }}
                    onBlur={() => setEditingShapeId(null)}
                    placeholder="Type note..."
                    className={`pointer-events-auto absolute inset-1 resize-none border-none bg-transparent p-2 text-sm text-[#1A1A1A] outline-none ${
                      selectedShapeObj.kind === 'sticky'
                        ? 'bg-[#FFF5CC]/95 text-left font-medium'
                        : 'bg-white/95 text-center font-semibold'
                    }`}
                  />
                )}
              </div>
            );
          })()}

          {/* Interactive Microsoft Paint-style Text Blocks */}
          {page.textBlocks.map((block) => {
            const isSelected = selectedItem?.type === 'text' && selectedItem.id === block.id;
            const isEditing = editingTextId === block.id;
            const showFrame = isSelected || isEditing;
            const interactive =
              tool === 'select' || tool === 'text' || tool === 'eraser' || showFrame;
            const showControlsBelow = block.y < 52;
            const alignControlsRight = block.x > width - 410;
            const minH = block.height ?? Math.max(36, Math.round(block.fontSize * 1.6));

            return (
              <div
                key={block.id}
                ref={(el) => {
                  if (el) textBoxRefs.current.set(block.id, el);
                  else textBoxRefs.current.delete(block.id);
                }}
                data-testid="text-block-box"
                data-editing={isEditing ? 'true' : 'false'}
                onPointerDown={(e) => handleTextPointerDown(e, block)}
                onPointerEnter={() => setHoveringTextBox(true)}
                onPointerLeave={() => setHoveringTextBox(false)}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onActivatePage();
                  setSelectedItem({ type: 'text', id: block.id });
                  setEditingTextId(block.id);
                }}
                className={`absolute ${
                  interactive ? 'pointer-events-auto' : 'pointer-events-none'
                } ${
                  showFrame
                    ? `z-20 border-[1.5px] border-dashed border-[#1B4F9C] ${
                        darkSheet ? 'bg-black/25' : 'bg-white/65'
                      }`
                    : tool === 'select' || tool === 'text'
                      ? 'hover:outline hover:outline-1 hover:outline-dashed hover:outline-[#1B4F9C]/50'
                      : ''
                }`}
                style={{
                  left: `${block.x}px`,
                  top: `${block.y}px`,
                  width: `${block.width}px`,
                  minHeight: `${minH}px`,
                }}
              >
                {/* Floating compact text formatting bar (MS Paint / Notes style) */}
                {showFrame && (
                  <div
                    role="toolbar"
                    aria-label="Text box formatting"
                    onMouseDown={(e) => e.preventDefault()}
                    onPointerDown={(e) => e.stopPropagation()}
                    className={`absolute z-30 flex w-max items-center gap-0.5 rounded-lg border border-[#E3E3DF] bg-white px-1.5 py-1 text-[#1A1A1A] shadow-[0_4px_14px_rgba(16,24,40,0.14)] ${
                      alignControlsRight ? 'right-0' : 'left-0'
                    } ${
                      showControlsBelow ? 'top-full mt-2.5' : 'bottom-full mb-2.5'
                    }`}
                  >
                    {/* Move grip */}
                    <button
                      type="button"
                      onPointerDown={(e) => startTextMove(e, block)}
                      aria-label="Drag to move text box"
                      title="Drag to move"
                      className="flex h-6 w-5 cursor-move items-center justify-center rounded text-[#666662] hover:bg-[#F3F3F0] hover:text-[#1A1A1A]"
                    >
                      <GripHorizontal className="h-3.5 w-3.5" />
                    </button>

                    <div className="mx-0.5 h-4 w-px bg-[#E3E3DF]" aria-hidden="true" />

                    {/* Font size stepper */}
                    <button
                      type="button"
                      aria-label="Decrease font size"
                      title="Smaller text"
                      onClick={() => {
                        const nextSize = Math.max(10, block.fontSize - 2);
                        updateTextBlock(block.id, { fontSize: nextSize });
                        onUpdateSettings?.({ textFontSize: nextSize });
                      }}
                      className="flex h-6 w-5 items-center justify-center rounded text-[#4A4A46] hover:bg-[#F3F3F0]"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="min-w-[24px] text-center font-mono-num text-[11px] font-medium">
                      {block.fontSize}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase font size"
                      title="Larger text"
                      onClick={() => {
                        const nextSize = Math.min(72, block.fontSize + 2);
                        updateTextBlock(block.id, { fontSize: nextSize });
                        onUpdateSettings?.({ textFontSize: nextSize });
                      }}
                      className="flex h-6 w-5 items-center justify-center rounded text-[#4A4A46] hover:bg-[#F3F3F0]"
                    >
                      <Plus className="h-3 w-3" />
                    </button>

                    <div className="mx-0.5 h-4 w-px bg-[#E3E3DF]" aria-hidden="true" />

                    {/* Bold / Italic */}
                    <button
                      type="button"
                      aria-label="Bold"
                      aria-pressed={block.bold}
                      onClick={() => {
                        const next = !block.bold;
                        updateTextBlock(block.id, { bold: next });
                        onUpdateSettings?.({ textBold: next });
                      }}
                      className={`flex h-6 w-6 items-center justify-center rounded ${
                        block.bold ? 'bg-[#EBF1FA] text-[#1B4F9C]' : 'text-[#4A4A46] hover:bg-[#F3F3F0]'
                      }`}
                    >
                      <Bold className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Italic"
                      aria-pressed={block.italic}
                      onClick={() => {
                        const next = !block.italic;
                        updateTextBlock(block.id, { italic: next });
                        onUpdateSettings?.({ textItalic: next });
                      }}
                      className={`flex h-6 w-6 items-center justify-center rounded ${
                        block.italic ? 'bg-[#EBF1FA] text-[#1B4F9C]' : 'text-[#4A4A46] hover:bg-[#F3F3F0]'
                      }`}
                    >
                      <Italic className="h-3 w-3" />
                    </button>

                    {/* Align */}
                    <div className="mx-0.5 h-4 w-px bg-[#E3E3DF]" aria-hidden="true" />
                    {([
                      { id: 'left', icon: AlignLeft, label: 'Align left' },
                      { id: 'center', icon: AlignCenter, label: 'Align center' },
                      { id: 'right', icon: AlignRight, label: 'Align right' },
                    ] as const).map(({ id: alignId, icon: Icon, label }) => (
                      <button
                        key={alignId}
                        type="button"
                        aria-label={label}
                        aria-pressed={block.align === alignId}
                        onClick={() => updateTextBlock(block.id, { align: alignId })}
                        className={`flex h-6 w-6 items-center justify-center rounded ${
                          block.align === alignId
                            ? 'bg-[#EBF1FA] text-[#1B4F9C]'
                            : 'text-[#4A4A46] hover:bg-[#F3F3F0]'
                        }`}
                      >
                        <Icon className="h-3 w-3" />
                      </button>
                    ))}

                    {/* Ink color dots */}
                    <div className="mx-0.5 h-4 w-px bg-[#E3E3DF]" aria-hidden="true" />
                    <div className="flex items-center gap-1 px-0.5">
                      {TEXT_QUICK_COLORS.map((sw) => (
                        <button
                          key={sw.value}
                          type="button"
                          aria-label={`Text color ${sw.label}`}
                          title={sw.label}
                          onClick={() => {
                            updateTextBlock(block.id, { color: sw.value });
                            onUpdateSettings?.({ textColor: sw.value });
                          }}
                          className={`h-3.5 w-3.5 rounded-full border border-black/20 ${
                            block.color.toLowerCase() === sw.value.toLowerCase()
                              ? 'ring-2 ring-[#1B4F9C] ring-offset-1'
                              : ''
                          }`}
                          style={{ backgroundColor: sw.value }}
                        />
                      ))}
                    </div>

                    <div className="mx-0.5 h-4 w-px bg-[#E3E3DF]" aria-hidden="true" />

                    {/* Done & Delete */}
                    <button
                      type="button"
                      aria-label="Finish editing text"
                      title="Done (Esc)"
                      onClick={(e) => {
                        e.stopPropagation();
                        finishEditingText(block.id);
                        setSelectedItem(null);
                      }}
                      className="flex h-6 w-6 items-center justify-center rounded text-[#1E6B45] hover:bg-[#E6F4EC]"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete text block"
                      title="Delete text box"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteSelected();
                      }}
                      className="flex h-6 w-6 items-center justify-center rounded text-[#B42318] hover:bg-[#FEE4E2]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                )}

                {/* 8 square MS Paint-style resize handles */}
                {showFrame &&
                  RESIZE_HANDLES.map((h) => (
                    <div
                      key={h.id}
                      role="separator"
                      aria-label={`Resize text box ${h.id}`}
                      data-resize-handle={h.id}
                      onMouseDown={(e) => e.preventDefault()}
                      onPointerDown={(e) => startTextResize(e, block, h.id)}
                      className={`absolute z-30 h-2.5 w-2.5 rounded-[2px] border-[1.5px] border-[#1B4F9C] bg-white shadow-xs ${h.className} ${h.cursor}`}
                    />
                  ))}

                {/* Editable text area or static rendered text */}
                {isEditing ? (
                  <textarea
                    ref={activeTextareaRef}
                    aria-label="Edit note text"
                    value={block.text}
                    placeholder="Type text..."
                    onChange={(e) => {
                      const val = e.target.value;
                      updateTextBlock(block.id, { text: val });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        finishEditingText(block.id);
                        setSelectedItem(null);
                      }
                    }}
                    onBlur={(e) => {
                      // Ignore blur when clicking toolbar/resize handles inside this text box
                      const boxEl = textBoxRefs.current.get(block.id);
                      if (
                        e.relatedTarget &&
                        boxEl &&
                        boxEl.contains(e.relatedTarget as Node)
                      ) {
                        return;
                      }
                      if (resizeRef.current || dragRef.current) return;
                      finishEditingText(block.id);
                    }}
                    className="block h-full w-full resize-none border-none bg-transparent px-1.5 py-1 outline-none"
                    style={{
                      minHeight: `${minH}px`,
                      fontSize: `${block.fontSize}px`,
                      lineHeight: 1.42,
                      color: block.color,
                      fontWeight: block.bold ? 700 : 400,
                      fontStyle: block.italic ? 'italic' : 'normal',
                      textAlign: block.align,
                    }}
                  />
                ) : (
                  <div
                    className={`whitespace-pre-wrap break-words px-1.5 py-1 ${
                      tool === 'select' ? 'cursor-move' : tool === 'text' ? 'cursor-text' : ''
                    }`}
                    style={{
                      minHeight: `${minH}px`,
                      fontSize: `${block.fontSize}px`,
                      lineHeight: 1.42,
                      color: block.color,
                      fontWeight: block.bold ? 700 : 400,
                      fontStyle: block.italic ? 'italic' : 'normal',
                      textAlign: block.align,
                    }}
                  >
                    {block.text || (
                      <span className="text-[#98A2B3]">Click to type</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
