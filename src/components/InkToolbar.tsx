import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Bold,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Eraser,
  Highlighter,
  Italic,
  Minus,
  MousePointer2,
  PenTool,
  Pencil,
  Pin,
  PinOff,
  Redo2,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import type { ShapeKind, ToolMode, ToolSettings } from '../types';

interface InkToolbarProps {
  /** 'vertical' sits on the left side (Portrait mode); 'horizontal' sits above (Landscape mode) */
  placement: 'left' | 'top';
  tool: ToolMode;
  onSelectTool: (tool: ToolMode) => void;
  settings: ToolSettings;
  onUpdateSettings: (partial: Partial<ToolSettings>) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClearPage: () => void;
  minimized: boolean;
  onSetMinimized: (val: boolean) => void;
  pinnedOpen: boolean;
  onTogglePinnedOpen: () => void;
}

const INK_SWATCHES = [
  { label: 'Charcoal', value: '#1A1A1A' },
  { label: 'Ink Blue', value: '#1B4F9C' },
  { label: 'Crimson', value: '#B42318' },
  { label: 'Forest', value: '#1E6B45' },
  { label: 'Slate', value: '#475467' },
  { label: 'Amber', value: '#B56A0E' },
  { label: 'Chalk White', value: '#F2F4F7' },
];

const HIGHLIGHTER_SWATCHES = [
  { label: 'Yellow', value: '#FDE047' },
  { label: 'Sky Blue', value: '#93C5FD' },
  { label: 'Mint', value: '#86EFAC' },
  { label: 'Rose', value: '#FDA4AF' },
];

const LASER_SWATCHES = [
  { label: 'Rose Red', value: '#EF4444' },
  { label: 'Amber Gold', value: '#F59E0B' },
  { label: 'Ink Blue', value: '#2563EB' },
  { label: 'Emerald', value: '#10B981' },
];

const SHAPE_OPTIONS: { id: ShapeKind; label: string; icon: typeof Square }[] = [
  { id: 'rect', label: 'Rectangle', icon: Square },
  { id: 'ellipse', label: 'Circle', icon: Circle },
  { id: 'line', label: 'Line', icon: Minus },
  { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
  { id: 'sticky', label: 'Sticky Note', icon: StickyNote },
];

const TOOL_ITEMS: { id: ToolMode; label: string; shortcut: string; icon: typeof PenTool }[] = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: MousePointer2 },
  { id: 'pen', label: 'Pen', shortcut: 'P', icon: PenTool },
  { id: 'sketch', label: 'Sketch', shortcut: 'S', icon: Pencil },
  { id: 'highlighter', label: 'Highlight', shortcut: 'H', icon: Highlighter },
  { id: 'laser', label: 'Temp Highlight', shortcut: 'L', icon: Sparkles },
  { id: 'text', label: 'Text', shortcut: 'T', icon: Type },
  { id: 'shape', label: 'Shapes', shortcut: 'R', icon: Square },
  { id: 'eraser', label: 'Eraser', shortcut: 'E', icon: Eraser },
];

export function InkToolbar({
  placement,
  tool,
  onSelectTool,
  settings,
  onUpdateSettings,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onClearPage,
  minimized,
  onSetMinimized,
  pinnedOpen,
  onTogglePinnedOpen,
}: InkToolbarProps) {
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  // Close options strip whenever toolbar slides into minimized state
  useEffect(() => {
    if (minimized) {
      setOptionsOpen(false);
      setConfirmClear(false);
    }
  }, [minimized]);

  const activeToolMeta = TOOL_ITEMS.find((t) => t.id === tool) ?? TOOL_ITEMS[1];
  const ActiveIcon = activeToolMeta.icon;

  const activeColorDot =
    tool === 'pen'
      ? settings.penColor
      : tool === 'sketch'
        ? settings.sketchColor
        : tool === 'highlighter'
          ? settings.highlighterColor
          : tool === 'laser'
            ? settings.laserColor
            : tool === 'shape'
              ? settings.shapeColor
              : tool === 'text'
                ? settings.textColor
                : null;

  const handleToolClick = (id: ToolMode) => {
    setConfirmClear(false);
    if (tool === id && id !== 'select') {
      setOptionsOpen((v) => !v);
      return;
    }
    onSelectTool(id);
    setOptionsOpen(false);
    if (!pinnedOpen) {
      onSetMinimized(true);
    }
  };

  const isVertical = placement === 'left';

  const renderOptionsPanel = () => {
    if (!optionsOpen || minimized || tool === 'select') return null;

    return (
      <div
        aria-label="Tool options"
        className={`flex flex-wrap items-center gap-2.5 rounded-lg border border-[#E3E3DF] bg-white px-3 py-2 shadow-[0_6px_20px_rgba(16,24,40,0.10)] ${
          isVertical
            ? 'absolute left-full top-2 ml-2.5 z-30 w-56 flex-col items-stretch'
            : 'mt-2 justify-center'
        }`}
      >
        {tool === 'pen' && (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              {INK_SWATCHES.map((sw) => (
                <button
                  key={sw.value}
                  type="button"
                  aria-label={`Pen color ${sw.label}`}
                  title={sw.label}
                  onClick={() => onUpdateSettings({ penColor: sw.value })}
                  className={`h-5 w-5 rounded-full border border-black/15 transition-transform ${
                    settings.penColor === sw.value
                      ? 'scale-110 ring-2 ring-[#1B4F9C] ring-offset-2'
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: sw.value }}
                />
              ))}
            </div>
            <div className={`${isVertical ? 'h-px w-full' : 'h-4 w-px'} bg-[#E3E3DF]`} aria-hidden="true" />
            <div className="flex items-center gap-1">
              {[
                { label: 'Fine', value: 2 },
                { label: 'Medium', value: 4 },
                { label: 'Bold', value: 7 },
              ].map((sz) => (
                <button
                  key={sz.value}
                  type="button"
                  onClick={() => onUpdateSettings({ penSize: sz.value })}
                  className={`rounded px-2 py-1 text-xs font-medium ${
                    settings.penSize === sz.value
                      ? 'bg-[#EBF1FA] text-[#1B4F9C]'
                      : 'text-[#666662] hover:bg-[#F3F3F0]'
                  }`}
                >
                  {sz.label}
                </button>
              ))}
            </div>
          </>
        )}

        {tool === 'sketch' && (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              {INK_SWATCHES.map((sw) => (
                <button
                  key={sw.value}
                  type="button"
                  aria-label={`Sketch color ${sw.label}`}
                  title={sw.label}
                  onClick={() => onUpdateSettings({ sketchColor: sw.value })}
                  className={`h-5 w-5 rounded-full border border-black/15 transition-transform ${
                    settings.sketchColor === sw.value
                      ? 'scale-110 ring-2 ring-[#1B4F9C] ring-offset-2'
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: sw.value }}
                />
              ))}
            </div>
            <div className={`${isVertical ? 'h-px w-full' : 'h-4 w-px'} bg-[#E3E3DF]`} aria-hidden="true" />
            <div className="flex items-center gap-1">
              {[
                { label: 'Light', value: 2 },
                { label: 'Soft', value: 3.5 },
                { label: 'Broad', value: 6 },
              ].map((sz) => (
                <button
                  key={sz.value}
                  type="button"
                  onClick={() => onUpdateSettings({ sketchSize: sz.value })}
                  className={`rounded px-2 py-1 text-xs font-medium ${
                    settings.sketchSize === sz.value
                      ? 'bg-[#EBF1FA] text-[#1B4F9C]'
                      : 'text-[#666662] hover:bg-[#F3F3F0]'
                  }`}
                >
                  {sz.label}
                </button>
              ))}
            </div>
          </>
        )}

        {tool === 'highlighter' && (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              {HIGHLIGHTER_SWATCHES.map((sw) => (
                <button
                  key={sw.value}
                  type="button"
                  aria-label={`Highlighter color ${sw.label}`}
                  title={sw.label}
                  onClick={() => onUpdateSettings({ highlighterColor: sw.value })}
                  className={`h-5 w-5 rounded-full border border-black/10 transition-transform ${
                    settings.highlighterColor === sw.value
                      ? 'scale-110 ring-2 ring-[#1B4F9C] ring-offset-2'
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: sw.value }}
                />
              ))}
            </div>
            <div className={`${isVertical ? 'h-px w-full' : 'h-4 w-px'} bg-[#E3E3DF]`} aria-hidden="true" />
            <div className="flex items-center gap-1">
              {[
                { label: 'Narrow', value: 14 },
                { label: 'Wide', value: 22 },
                { label: 'Chisel', value: 30 },
              ].map((sz) => (
                <button
                  key={sz.value}
                  type="button"
                  onClick={() => onUpdateSettings({ highlighterSize: sz.value })}
                  className={`rounded px-2 py-1 text-xs font-medium ${
                    settings.highlighterSize === sz.value
                      ? 'bg-[#EBF1FA] text-[#1B4F9C]'
                      : 'text-[#666662] hover:bg-[#F3F3F0]'
                  }`}
                >
                  {sz.label}
                </button>
              ))}
            </div>
          </>
        )}

        {tool === 'laser' && (
          <>
            <span className="text-[11px] font-medium text-[#666662]">
              Fades away automatically after drawing
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {LASER_SWATCHES.map((sw) => (
                <button
                  key={sw.value}
                  type="button"
                  aria-label={`Temporary highlighter color ${sw.label}`}
                  title={sw.label}
                  onClick={() => onUpdateSettings({ laserColor: sw.value })}
                  className={`h-5 w-5 rounded-full border border-black/10 transition-transform ${
                    settings.laserColor === sw.value
                      ? 'scale-110 ring-2 ring-[#1B4F9C] ring-offset-2'
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: sw.value }}
                />
              ))}
            </div>
            <div className={`${isVertical ? 'h-px w-full' : 'h-4 w-px'} bg-[#E3E3DF]`} aria-hidden="true" />
            <div className="flex items-center gap-1">
              {[
                { label: 'Thin', value: 6 },
                { label: 'Medium', value: 11 },
                { label: 'Broad', value: 18 },
              ].map((sz) => (
                <button
                  key={sz.value}
                  type="button"
                  onClick={() => onUpdateSettings({ laserSize: sz.value })}
                  className={`rounded px-2 py-1 text-xs font-medium ${
                    settings.laserSize === sz.value
                      ? 'bg-[#EBF1FA] text-[#1B4F9C]'
                      : 'text-[#666662] hover:bg-[#F3F3F0]'
                  }`}
                >
                  {sz.label}
                </button>
              ))}
            </div>
          </>
        )}

        {tool === 'text' && (
          <>
            <span className="text-xs text-[#666662]">Click sheet to add text</span>
            <div className="flex items-center gap-1">
              {[13, 16, 20, 26].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onUpdateSettings({ textFontSize: sz })}
                  className={`rounded px-2 py-1 font-mono-num text-xs font-medium ${
                    settings.textFontSize === sz
                      ? 'bg-[#EBF1FA] text-[#1B4F9C]'
                      : 'text-[#666662] hover:bg-[#F3F3F0]'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Toggle bold text"
                aria-pressed={settings.textBold}
                onClick={() => onUpdateSettings({ textBold: !settings.textBold })}
                className={`flex h-7 w-7 items-center justify-center rounded ${
                  settings.textBold ? 'bg-[#EBF1FA] text-[#1B4F9C]' : 'text-[#666662] hover:bg-[#F3F3F0]'
                }`}
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Toggle italic text"
                aria-pressed={settings.textItalic}
                onClick={() => onUpdateSettings({ textItalic: !settings.textItalic })}
                className={`flex h-7 w-7 items-center justify-center rounded ${
                  settings.textItalic ? 'bg-[#EBF1FA] text-[#1B4F9C]' : 'text-[#666662] hover:bg-[#F3F3F0]'
                }`}
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {INK_SWATCHES.slice(0, 5).concat(INK_SWATCHES[6]).map((sw) => (
                <button
                  key={sw.value}
                  type="button"
                  aria-label={`Text color ${sw.label}`}
                  title={sw.label}
                  onClick={() => onUpdateSettings({ textColor: sw.value })}
                  className={`h-4 w-4 rounded-full border border-black/15 ${
                    settings.textColor === sw.value
                      ? 'ring-2 ring-[#1B4F9C] ring-offset-2'
                      : ''
                  }`}
                  style={{ backgroundColor: sw.value }}
                />
              ))}
            </div>
          </>
        )}

        {tool === 'shape' && (
          <>
            <div className="flex flex-wrap items-center gap-1">
              {SHAPE_OPTIONS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onUpdateSettings({ shapeKind: id })}
                  aria-label={label}
                  title={label}
                  className={`flex h-7 items-center gap-1 rounded px-2 text-xs font-medium ${
                    settings.shapeKind === id
                      ? 'bg-[#EBF1FA] text-[#1B4F9C]'
                      : 'text-[#666662] hover:bg-[#F3F3F0]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className={isVertical ? 'inline' : 'hidden sm:inline'}>{label}</span>
                </button>
              ))}
            </div>
            <div className={`${isVertical ? 'h-px w-full' : 'h-4 w-px'} bg-[#E3E3DF]`} aria-hidden="true" />
            <div className="flex flex-wrap items-center gap-1.5">
              {INK_SWATCHES.slice(0, 5).map((sw) => (
                <button
                  key={sw.value}
                  type="button"
                  aria-label={`Shape color ${sw.label}`}
                  title={sw.label}
                  onClick={() => onUpdateSettings({ shapeColor: sw.value })}
                  className={`h-4 w-4 rounded-full border border-black/15 ${
                    settings.shapeColor === sw.value
                      ? 'ring-2 ring-[#1B4F9C] ring-offset-2'
                      : ''
                  }`}
                  style={{ backgroundColor: sw.value }}
                />
              ))}
            </div>
          </>
        )}

        {tool === 'eraser' && (
          <>
            {/* Classic partial vs Whole object mode */}
            <div className={`flex items-center gap-0.5 rounded-md bg-[#EFEFEB] p-0.5 ${isVertical ? 'w-full' : ''}`}>
              <button
                type="button"
                onClick={() => onUpdateSettings({ eraserMode: 'classic' })}
                aria-pressed={settings.eraserMode === 'classic'}
                title="Erase only the touched part of strokes"
                className={`${isVertical ? 'flex-1 text-center' : ''} rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                  settings.eraserMode === 'classic'
                    ? 'bg-white text-[#1B4F9C] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                    : 'text-[#666662] hover:text-[#1A1A1A]'
                }`}
              >
                Classic
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ eraserMode: 'object' })}
                aria-pressed={settings.eraserMode === 'object'}
                title="Erase whole strokes or shapes on touch"
                className={`${isVertical ? 'flex-1 text-center' : ''} rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                  settings.eraserMode === 'object'
                    ? 'bg-white text-[#1B4F9C] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                    : 'text-[#666662] hover:text-[#1A1A1A]'
                }`}
              >
                Whole
              </button>
            </div>

            <div className={`${isVertical ? 'h-px w-full' : 'h-4 w-px'} bg-[#E3E3DF]`} aria-hidden="true" />

            {/* Size presets with visual circle preview */}
            <div
              className={`flex items-center gap-1 ${isVertical ? 'w-full justify-between' : ''}`}
              role="group"
              aria-label="Eraser sizes"
            >
              {[
                { label: 'XS', value: 6, dot: 6 },
                { label: 'S', value: 12, dot: 9 },
                { label: 'M', value: 18, dot: 13 },
                { label: 'L', value: 28, dot: 17 },
                { label: 'XL', value: 42, dot: 21 },
              ].map((sz) => {
                const active = settings.eraserRadius === sz.value;
                return (
                  <button
                    key={sz.value}
                    type="button"
                    onClick={() => onUpdateSettings({ eraserRadius: sz.value })}
                    aria-label={`Eraser size ${sz.label} (${sz.value * 2}px)`}
                    aria-pressed={active}
                    title={`${sz.label} (${sz.value * 2}px)`}
                    className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                      active
                        ? 'bg-[#EBF1FA] ring-1 ring-[#1B4F9C]'
                        : 'hover:bg-[#F3F3F0]'
                    }`}
                  >
                    <span
                      className={`rounded-full border ${
                        active
                          ? 'border-[#1B4F9C] bg-[#1B4F9C]/20'
                          : 'border-[#666662] bg-[#666662]/15'
                      }`}
                      style={{ width: `${sz.dot}px`, height: `${sz.dot}px` }}
                    />
                  </button>
                );
              })}
            </div>

            {/* Fine-tune slider */}
            <label
              className={`flex items-center gap-2 text-[11px] font-mono-num text-[#666662] ${
                isVertical ? 'w-full' : ''
              }`}
            >
              <input
                type="range"
                min={6}
                max={64}
                step={2}
                value={settings.eraserRadius}
                aria-label="Eraser diameter slider"
                onChange={(e) => onUpdateSettings({ eraserRadius: Number(e.target.value) })}
                className={`h-1.5 accent-[#1B4F9C] cursor-pointer ${isVertical ? 'min-w-0 flex-1' : 'w-20'}`}
              />
              <span className="min-w-[34px] text-right text-[#1A1A1A]">
                {settings.eraserRadius * 2}px
              </span>
            </label>

            <div className={`${isVertical ? 'h-px w-full' : 'h-4 w-px'} bg-[#E3E3DF]`} aria-hidden="true" />
            {confirmClear ? (
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-[#666662]">Clear page?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearPage();
                    setConfirmClear(false);
                  }}
                  className="rounded bg-[#B42318] px-2 py-1 text-xs font-medium text-white hover:bg-[#912018]"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded px-2 py-1 text-xs text-[#666662] hover:bg-[#F3F3F0]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium text-[#B42318] hover:bg-[#FEE4E2]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear page
              </button>
            )}
          </>
        )}
      </div>
    );
  };

  // Minimized compact sliding chip
  if (minimized) {
    return (
      <div
        data-testid="ink-toolbar"
        data-placement={placement}
        data-minimized="true"
        className={`no-print z-20 flex shrink-0 transition-all duration-200 ease-out ${
          isVertical
            ? 'w-12 flex-col items-center border-r border-[#E3E3DF]/70 bg-[#ECEEF1] py-3'
            : 'items-center justify-center border-b border-[#E3E3DF]/70 bg-[#ECEEF1] px-3 py-1.5'
        }`}
      >
        <div
          className={`flex items-center gap-1 rounded-xl border border-[#E3E3DF] bg-white p-1 shadow-[0_2px_10px_rgba(16,24,40,0.08)] ${
            isVertical ? 'flex-col' : 'flex-row'
          }`}
        >
          <button
            type="button"
            onClick={() => onSetMinimized(false)}
            aria-label={`Expand toolbar (active: ${activeToolMeta.label})`}
            title={`Show tools (${activeToolMeta.label})`}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EBF1FA] text-[#1B4F9C] transition-colors hover:bg-[#DCE7F6]"
          >
            <ActiveIcon className="h-4 w-4" />
          </button>
          {activeColorDot && (
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
              style={{ backgroundColor: activeColorDot }}
            />
          )}
          {tool === 'eraser' && (
            <div
              className={`flex items-center gap-0.5 ${isVertical ? 'flex-col py-0.5' : 'flex-row px-0.5'}`}
              aria-label="Quick eraser sizes"
            >
              {[
                { label: 'S', value: 12, dot: 7 },
                { label: 'M', value: 18, dot: 11 },
                { label: 'L', value: 28, dot: 15 },
              ].map((sz) => {
                const active = settings.eraserRadius === sz.value;
                return (
                  <button
                    key={sz.value}
                    type="button"
                    onClick={() => onUpdateSettings({ eraserRadius: sz.value })}
                    aria-label={`Quick eraser ${sz.label}`}
                    aria-pressed={active}
                    title={`Eraser ${sz.value * 2}px`}
                    className={`flex h-6 w-6 items-center justify-center rounded ${
                      active ? 'bg-[#EBF1FA] ring-1 ring-[#1B4F9C]' : 'hover:bg-[#F3F3F0]'
                    }`}
                  >
                    <span
                      className={`rounded-full border ${
                        active ? 'border-[#1B4F9C] bg-[#1B4F9C]/25' : 'border-[#666662] bg-[#666662]/15'
                      }`}
                      style={{ width: `${sz.dot}px`, height: `${sz.dot}px` }}
                    />
                  </button>
                );
              })}
            </div>
          )}
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo (Ctrl+Z)"
            title="Undo (Ctrl+Z)"
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#4A4A46] hover:bg-[#F3F3F0] disabled:opacity-30"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSetMinimized(false)}
            aria-label="Show full toolbar"
            title="Expand toolbar"
            className="flex h-7 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-[#666662] hover:bg-[#F3F3F0] hover:text-[#1A1A1A]"
          >
            {isVertical ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <>
                <span className="hidden sm:inline">{activeToolMeta.label}</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="ink-toolbar"
      data-placement={placement}
      data-minimized="false"
      className={`no-print relative z-20 flex shrink-0 transition-all duration-200 ease-out ${
        isVertical
          ? 'w-[58px] flex-col items-center border-r border-[#E3E3DF]/70 bg-[#ECEEF1] py-3'
          : 'flex-col items-center border-b border-[#E3E3DF]/70 bg-[#ECEEF1] px-3 pb-2.5 pt-2.5'
      }`}
    >
      <div
        role="toolbar"
        aria-label="Drawing and writing tools"
        aria-orientation={isVertical ? 'vertical' : 'horizontal'}
        className={`flex items-center gap-0.5 rounded-xl border border-[#E3E3DF] bg-white p-1.5 shadow-[0_2px_10px_rgba(16,24,40,0.06)] ${
          isVertical ? 'flex-col' : 'max-w-full flex-row overflow-x-auto'
        }`}
      >
        {TOOL_ITEMS.map(({ id, label, shortcut, icon: Icon }) => {
          const active = tool === id;
          const showDot = active && activeColorDot !== null;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleToolClick(id)}
              aria-label={`${label} tool (${shortcut})`}
              aria-pressed={active}
              title={`${label} (${shortcut})`}
              className={`relative flex shrink-0 items-center justify-center rounded-lg text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#1B4F9C] ${
                isVertical ? 'h-9 w-9' : 'h-9 gap-1.5 px-2.5'
              } ${
                active
                  ? 'bg-[#EBF1FA] text-[#1B4F9C]'
                  : 'text-[#4A4A46] hover:bg-[#F3F3F0] hover:text-[#1A1A1A]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!isVertical && <span className="hidden xl:inline">{label}</span>}
              {showDot && (
                <span
                  aria-hidden="true"
                  className={`${
                    isVertical
                      ? 'absolute bottom-1 right-1 h-2 w-2'
                      : 'h-2.5 w-2.5'
                  } shrink-0 rounded-full border border-black/15`}
                  style={{ backgroundColor: activeColorDot }}
                />
              )}
            </button>
          );
        })}

        <div
          className={`${isVertical ? 'my-1 h-px w-6' : 'mx-1 h-5 w-px'} shrink-0 bg-[#E3E3DF]`}
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo (Ctrl+Z)"
          title="Undo (Ctrl+Z)"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#4A4A46] hover:bg-[#F3F3F0] hover:text-[#1A1A1A] disabled:opacity-35 disabled:hover:bg-transparent"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label="Redo (Ctrl+Y)"
          title="Redo (Ctrl+Y)"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#4A4A46] hover:bg-[#F3F3F0] hover:text-[#1A1A1A] disabled:opacity-35 disabled:hover:bg-transparent"
        >
          <Redo2 className="h-4 w-4" />
        </button>

        <div
          className={`${isVertical ? 'my-1 h-px w-6' : 'mx-1 h-5 w-px'} shrink-0 bg-[#E3E3DF]`}
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={onTogglePinnedOpen}
          aria-label={pinnedOpen ? 'Enable toolbar auto-minimize' : 'Keep toolbar open'}
          aria-pressed={pinnedOpen}
          title={pinnedOpen ? 'Toolbar pinned open (click for auto-hide)' : 'Auto-hide enabled (click to pin open)'}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
            pinnedOpen
              ? 'bg-[#EBF1FA] text-[#1B4F9C]'
              : 'text-[#666662] hover:bg-[#F3F3F0] hover:text-[#1A1A1A]'
          }`}
        >
          {pinnedOpen ? <Pin className="h-3.5 w-3.5" /> : <PinOff className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={() => onSetMinimized(true)}
          aria-label="Minimize toolbar"
          title="Minimize toolbar"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#666662] hover:bg-[#F3F3F0] hover:text-[#1A1A1A]"
        >
          {isVertical ? (
            <ChevronLeft className="h-4 w-4" />
          ) : (
            <ChevronUp className="h-4 w-4" />
          )}
        </button>
      </div>

      {renderOptionsPanel()}
    </div>
  );
}
