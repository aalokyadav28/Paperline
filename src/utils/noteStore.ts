import type { NoteDocument, NotePage, PageLayout, PaperStyle, SidebarFilter } from '../types';
import {
  MAX_BODY_TEXT_LENGTH,
  MAX_PAGES_PER_NOTE,
  MAX_SHAPES_PER_PAGE,
  MAX_STROKES_PER_PAGE,
  MAX_TEXT_BLOCKS_PER_PAGE,
  sanitizeId,
  sanitizeTitle,
} from './firestoreModel';

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return sanitizeId(`${prefix}_${ts}_${rand}`, prefix);
}

export function createBlankPage(
  order: number,
  layout: PageLayout = 'portrait',
  paperStyle: PaperStyle = 'ruled',
  now = new Date().toISOString(),
  sheetColor = '#FFFFFF',
): NotePage {
  return {
    id: makeId('pg'),
    order,
    layout,
    paperStyle,
    sheetColor,
    bodyText: '',
    strokes: [],
    shapes: [],
    textBlocks: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createBlankNote(
  title = 'Untitled Note',
  layout: PageLayout = 'portrait',
  paperStyle: PaperStyle = 'ruled',
  now = new Date().toISOString(),
  sheetColor = '#FFFFFF',
): NoteDocument {
  return {
    id: makeId('note'),
    title: sanitizeTitle(title),
    layout,
    paperStyle,
    pinned: false,
    pages: [createBlankPage(0, layout, paperStyle, now, sheetColor)],
    createdAt: now,
    updatedAt: now,
  };
}

export function duplicatePage(source: NotePage, newOrder: number, now = new Date().toISOString()): NotePage {
  return {
    ...source,
    id: makeId('pg'),
    order: newOrder,
    sheetColor: source.sheetColor ?? '#FFFFFF',
    strokes: source.strokes.map((s) => ({ ...s, id: makeId('st'), points: [...s.points] })),
    shapes: source.shapes.map((sh) => ({ ...sh, id: makeId('sh') })),
    textBlocks: source.textBlocks.map((tb) => ({ ...tb, id: makeId('tb') })),
    createdAt: now,
    updatedAt: now,
  };
}

export function deletePageFromNote(
  pages: NotePage[],
  pageId: string,
): { pages: NotePage[]; nextIndex: number; deleted: boolean } {
  if (pages.length <= 1) {
    return { pages, nextIndex: 0, deleted: false };
  }
  const idx = pages.findIndex((p) => p.id === pageId);
  if (idx === -1) {
    return { pages, nextIndex: 0, deleted: false };
  }
  const nextPages = pages
    .filter((p) => p.id !== pageId)
    .map((p, newIdx) => ({ ...p, order: newIdx }));
  const nextIndex = Math.min(idx, nextPages.length - 1);
  return { pages: nextPages, nextIndex, deleted: true };
}

export function isDarkSheetColor(hex = '#FFFFFF'): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return false;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.5;
}

export function filterNotes(
  notes: NoteDocument[],
  query: string,
  filter: SidebarFilter,
): NoteDocument[] {
  const q = query.trim().toLowerCase();
  return notes
    .filter((note) => {
      if (filter === 'pinned' && !note.pinned) return false;
      if (filter === 'portrait' && note.layout !== 'portrait') return false;
      if (filter === 'landscape' && note.layout !== 'landscape') return false;
      if (!q) return true;
      if (note.title.toLowerCase().includes(q)) return true;
      return note.pages.some(
        (p) =>
          p.bodyText.toLowerCase().includes(q) ||
          p.textBlocks.some((tb) => tb.text.toLowerCase().includes(q)) ||
          p.shapes.some((sh) => (sh.label ?? '').toLowerCase().includes(q)),
      );
    })
    .slice()
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export function getNotePreview(note: NoteDocument): string {
  const firstPage = note.pages[0];
  if (!firstPage) return 'Empty canvas';
  const textParts = [
    firstPage.bodyText.trim(),
    ...firstPage.textBlocks.map((tb) => tb.text.trim()),
  ]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ');
  if (textParts.length > 0) {
    return textParts.slice(0, 72);
  }
  const strokeCount = note.pages.reduce((acc, p) => acc + p.strokes.length, 0);
  const shapeCount = note.pages.reduce((acc, p) => acc + p.shapes.length, 0);
  if (strokeCount > 0 || shapeCount > 0) {
    const parts: string[] = [];
    if (strokeCount > 0) parts.push(`${strokeCount} stroke${strokeCount === 1 ? '' : 's'}`);
    if (shapeCount > 0) parts.push(`${shapeCount} shape${shapeCount === 1 ? '' : 's'}`);
    return `Sketch · ${parts.join(', ')}`;
  }
  return 'Blank canvas';
}

export function formatRelativeTime(iso: string, nowMs = Date.now()): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  const d = new Date(ts);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export interface HistoryStack<T> {
  past: T[];
  present: T;
  future: T[];
}

export function createHistory<T>(initial: T): HistoryStack<T> {
  return { past: [], present: initial, future: [] };
}

export function pushHistory<T>(
  history: HistoryStack<T>,
  next: T,
  maxDepth = 40,
): HistoryStack<T> {
  const past = [...history.past, history.present];
  if (past.length > maxDepth) {
    past.splice(0, past.length - maxDepth);
  }
  return { past, present: next, future: [] };
}

export function undoHistory<T>(history: HistoryStack<T>): HistoryStack<T> {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future].slice(0, 40),
  };
}

export function redoHistory<T>(history: HistoryStack<T>): HistoryStack<T> {
  if (history.future.length === 0) return history;
  const next = history.future[0];
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
  };
}

const VALID_LAYOUTS = new Set<PageLayout>(['portrait', 'landscape']);
const VALID_PAPERS = new Set<PaperStyle>(['blank', 'ruled', 'grid', 'dot']);

export function validateAndNormalizeImportedNote(raw: unknown): NoteDocument | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.title !== 'string' || !Array.isArray(obj.pages) || obj.pages.length === 0) {
    return null;
  }
  const now = new Date().toISOString();
  const layout: PageLayout = VALID_LAYOUTS.has(obj.layout as PageLayout)
    ? (obj.layout as PageLayout)
    : 'portrait';
  const paperStyle: PaperStyle = VALID_PAPERS.has(obj.paperStyle as PaperStyle)
    ? (obj.paperStyle as PaperStyle)
    : 'ruled';

  const pages: NotePage[] = obj.pages
    .slice(0, MAX_PAGES_PER_NOTE)
    .map((p, idx) => {
      const pageObj = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
      const pageLayout: PageLayout = VALID_LAYOUTS.has(pageObj.layout as PageLayout)
        ? (pageObj.layout as PageLayout)
        : layout;
      const pagePaper: PaperStyle = VALID_PAPERS.has(pageObj.paperStyle as PaperStyle)
        ? (pageObj.paperStyle as PaperStyle)
        : paperStyle;
      return {
        id: makeId('pg'),
        order: idx,
        layout: pageLayout,
        paperStyle: pagePaper,
        sheetColor:
          typeof pageObj.sheetColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(pageObj.sheetColor)
            ? pageObj.sheetColor
            : '#FFFFFF',
        bodyText:
          typeof pageObj.bodyText === 'string'
            ? pageObj.bodyText.slice(0, MAX_BODY_TEXT_LENGTH)
            : '',
        strokes: Array.isArray(pageObj.strokes)
          ? (pageObj.strokes.slice(0, MAX_STROKES_PER_PAGE) as NotePage['strokes'])
          : [],
        shapes: Array.isArray(pageObj.shapes)
          ? (pageObj.shapes.slice(0, MAX_SHAPES_PER_PAGE) as NotePage['shapes'])
          : [],
        textBlocks: Array.isArray(pageObj.textBlocks)
          ? (pageObj.textBlocks.slice(0, MAX_TEXT_BLOCKS_PER_PAGE) as NotePage['textBlocks'])
          : [],
        createdAt: typeof pageObj.createdAt === 'string' ? pageObj.createdAt : now,
        updatedAt: now,
      };
    });

  return {
    id: makeId('note'),
    title: sanitizeTitle(obj.title),
    layout,
    paperStyle,
    pinned: Boolean(obj.pinned),
    pages,
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : now,
    updatedAt: now,
  };
}

export function slugifyFilename(title: string): string {
  const cleaned = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'paperline-note';
}
