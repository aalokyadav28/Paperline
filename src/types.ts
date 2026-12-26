export type PageLayout = 'portrait' | 'landscape';
export type PaperStyle = 'blank' | 'ruled' | 'grid' | 'dot';

export type ToolMode =
  | 'select'
  | 'pen'
  | 'sketch'
  | 'highlighter'
  | 'laser'
  | 'text'
  | 'shape'
  | 'eraser';

export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'arrow' | 'sticky';

export type EraserMode = 'classic' | 'object';

export type SidebarFilter = 'all' | 'pinned' | 'portrait' | 'landscape';

export interface SheetColorPreset {
  id: string;
  label: string;
  hex: string;
  isDark: boolean;
}

export const SHEET_COLOR_PRESETS: SheetColorPreset[] = [
  { id: 'white', label: 'Pure White', hex: '#FFFFFF', isDark: false },
  { id: 'cream', label: 'Warm Cream', hex: '#FAF6EE', isDark: false },
  { id: 'ivory', label: 'Soft Ivory', hex: '#FDF8E1', isDark: false },
  { id: 'mist', label: 'Mist Blue', hex: '#F1F5FA', isDark: false },
  { id: 'sage', label: 'Sage Tint', hex: '#F2F6F3', isDark: false },
  { id: 'slate', label: 'Slate Dark', hex: '#22262C', isDark: true },
];

export interface StrokePoint {
  x: number;
  y: number;
}

export interface Stroke {
  id: string;
  tool: 'pen' | 'sketch' | 'highlighter';
  color: string;
  size: number;
  opacity: number;
  /** Compact flat coordinate array [x0, y0, x1, y1, ...] rounded to 1 decimal place */
  points: number[];
}

export interface EphemeralStroke {
  id: string;
  color: string;
  size: number;
  points: number[];
  /** Timestamp (ms) when stroke finished drawing; null while still being drawn */
  releasedAt: number | null;
}

export interface ShapeItem {
  id: string;
  kind: ShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  fillColor?: string;
  strokeWidth: number;
  label?: string;
}

export interface TextBlock {
  id: string;
  x: number;
  y: number;
  width: number;
  height?: number;
  text: string;
  fontSize: number;
  color: string;
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right';
}

export interface NotePage {
  id: string;
  order: number;
  layout: PageLayout;
  paperStyle: PaperStyle;
  sheetColor?: string;
  bodyText: string;
  strokes: Stroke[];
  shapes: ShapeItem[];
  textBlocks: TextBlock[];
  createdAt: string;
  updatedAt: string;
}

export interface NoteDocument {
  id: string;
  title: string;
  layout: PageLayout;
  paperStyle: PaperStyle;
  pinned: boolean;
  pages: NotePage[];
  createdAt: string;
  updatedAt: string;
}

export interface ToolSettings {
  penColor: string;
  penSize: number;
  sketchColor: string;
  sketchSize: number;
  highlighterColor: string;
  highlighterSize: number;
  laserColor: string;
  laserSize: number;
  textFontSize: number;
  textColor: string;
  textBold: boolean;
  textItalic: boolean;
  shapeKind: ShapeKind;
  shapeColor: string;
  shapeStrokeWidth: number;
  eraserMode: EraserMode;
  eraserRadius: number;
}

export interface SelectedItem {
  type: 'text' | 'shape';
  id: string;
}

export interface PdfExportOptions {
  selectedPageIds: string[];
  orientationMode: 'match' | 'portrait' | 'landscape';
  includePaperPattern: boolean;
}
