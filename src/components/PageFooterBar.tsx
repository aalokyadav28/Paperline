import { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  FilePlus2,
  Maximize2,
  Minus,
  Plus,
  RectangleHorizontal,
  RectangleVertical,
  Trash2,
} from 'lucide-react';
import { SHEET_COLOR_PRESETS, type PageLayout, type PaperStyle } from '../types';
import { MAX_ZOOM, MIN_ZOOM } from '../utils/geometry';
import { ZoomMenu } from './ZoomMenu';

interface PageFooterBarProps {
  pageIndex: number;
  pageCount: number;
  layout: PageLayout;
  paperStyle: PaperStyle;
  sheetColor: string;
  zoom: number;
  onPrevPage: () => void;
  onNextPage: () => void;
  onAddPage: () => void;
  onDuplicatePage: () => void;
  onDeletePage: () => void;
  onChangeLayout: (layout: PageLayout) => void;
  onChangePaperStyle: (style: PaperStyle) => void;
  onChangeSheetColor: (hex: string) => void;
  onSetZoom: (zoom: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomFit: () => void;
}

const PAPER_OPTIONS: { id: PaperStyle; label: string }[] = [
  { id: 'blank', label: 'Blank' },
  { id: 'ruled', label: 'Ruled' },
  { id: 'grid', label: 'Square Grid' },
  { id: 'dot', label: 'Dot Grid' },
];

export function PageFooterBar({
  pageIndex,
  pageCount,
  layout,
  paperStyle,
  sheetColor,
  zoom,
  onPrevPage,
  onNextPage,
  onAddPage,
  onDuplicatePage,
  onDeletePage,
  onChangeLayout,
  onChangePaperStyle,
  onChangeSheetColor,
  onSetZoom,
  onZoomIn,
  onZoomOut,
  onZoomFit,
}: PageFooterBarProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);
  const zoomTriggerRef = useRef<HTMLButtonElement | null>(null);
  const zoomPct = Math.round(zoom * 100);

  return (
    <div className="no-print relative flex h-11 shrink-0 items-center justify-between gap-2 border-t border-[#E3E3DF] bg-[#F7F7F5] px-3 text-xs">
      {/* Page navigation + add / duplicate / delete */}
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onPrevPage}
          disabled={pageIndex <= 0}
          aria-label="Previous page"
          className="flex h-7 w-7 items-center justify-center rounded text-[#4A4A46] hover:bg-[#EFEFEB] disabled:opacity-35"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="min-w-[68px] text-center font-mono-num text-xs text-[#1A1A1A]">
          Page {pageIndex + 1}/{pageCount}
        </span>
        <button
          type="button"
          onClick={onNextPage}
          disabled={pageIndex >= pageCount - 1}
          aria-label="Next page"
          className="flex h-7 w-7 items-center justify-center rounded text-[#4A4A46] hover:bg-[#EFEFEB] disabled:opacity-35"
        >
          <ChevronRight className="h-4 w-4" />
        </button>

        <div className="mx-1 h-4 w-px bg-[#E3E3DF]" aria-hidden="true" />

        <button
          type="button"
          onClick={onAddPage}
          aria-label="Add blank page"
          title="Add blank page"
          className="flex h-7 items-center gap-1 rounded px-2 font-medium text-[#1A1A1A] hover:bg-[#EFEFEB] whitespace-nowrap"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Add page</span>
        </button>
        <button
          type="button"
          onClick={onDuplicatePage}
          aria-label="Duplicate current page"
          title="Duplicate current page"
          className="flex h-7 w-7 items-center justify-center rounded text-[#666662] hover:bg-[#EFEFEB] hover:text-[#1A1A1A]"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>

        {confirmDelete ? (
          <div className="flex items-center gap-1 rounded-md border border-[#E3E3DF] bg-white px-1.5 py-0.5">
            <button
              type="button"
              onClick={() => {
                onDeletePage();
                setConfirmDelete(false);
              }}
              aria-label="Confirm delete page"
              className="rounded bg-[#B42318] px-2 py-0.5 text-[11px] font-medium text-white hover:bg-[#912018]"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              aria-label="Cancel delete page"
              className="rounded px-1.5 py-0.5 text-[11px] text-[#666662] hover:bg-[#F3F3F0]"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            disabled={pageCount <= 1}
            aria-label="Delete current page"
            title={pageCount <= 1 ? 'Cannot delete the only page' : 'Delete current page'}
            className="flex h-7 w-7 items-center justify-center rounded text-[#666662] hover:bg-[#FEE4E2] hover:text-[#B42318] disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[#666662]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Layout, Paper style & Sheet color */}
      <div className="flex shrink-0 items-center gap-2">
        <div
          role="group"
          aria-label="Page orientation"
          className="flex items-center gap-0.5 rounded-md bg-[#EFEFEB] p-0.5"
        >
          <button
            type="button"
            onClick={() => onChangeLayout('portrait')}
            aria-label="Portrait A4"
            aria-pressed={layout === 'portrait'}
            title="A4 Portrait (210 × 297 mm)"
            className={`flex h-6 items-center gap-1 rounded px-2 text-[11px] font-medium whitespace-nowrap ${
              layout === 'portrait'
                ? 'bg-white text-[#1B4F9C] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                : 'text-[#666662] hover:text-[#1A1A1A]'
            }`}
          >
            <RectangleVertical className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Portrait</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeLayout('landscape')}
            aria-label="Landscape A4"
            aria-pressed={layout === 'landscape'}
            title="A4 Landscape (297 × 210 mm)"
            className={`flex h-6 items-center gap-1 rounded px-2 text-[11px] font-medium whitespace-nowrap ${
              layout === 'landscape'
                ? 'bg-white text-[#1B4F9C] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                : 'text-[#666662] hover:text-[#1A1A1A]'
            }`}
          >
            <RectangleHorizontal className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Landscape</span>
          </button>
        </div>

        <label className="hidden items-center sm:flex">
          <span className="sr-only">Paper style</span>
          <select
            value={paperStyle}
            onChange={(e) => onChangePaperStyle(e.target.value as PaperStyle)}
            aria-label="Paper style"
            className="h-7 rounded-md border border-[#E3E3DF] bg-white px-2 text-xs font-medium text-[#1A1A1A] focus:border-[#1B4F9C] focus:outline-none"
          >
            {PAPER_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {/* Sheet color picker */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => {
              setZoomMenuOpen(false);
              setColorMenuOpen((v) => !v);
            }}
            aria-label="Choose sheet color"
            aria-expanded={colorMenuOpen}
            title="Sheet color"
            className="flex h-7 items-center gap-1.5 rounded-md border border-[#E3E3DF] bg-white px-2 text-xs font-medium text-[#1A1A1A] hover:bg-[#EFEFEB]"
          >
            <span
              className="h-3.5 w-3.5 rounded-full border border-black/20"
              style={{ backgroundColor: sheetColor }}
              aria-hidden="true"
            />
            <span className="hidden xl:inline">Sheet</span>
          </button>

          {colorMenuOpen && (
            <div
              role="menu"
              aria-label="Sheet colors"
              className="absolute bottom-9 right-0 z-30 w-44 rounded-lg border border-[#E3E3DF] bg-white p-2 shadow-lg"
            >
              <p className="mb-1.5 px-1 text-[11px] font-semibold text-[#666662]">
                Sheet color
              </p>
              <div className="space-y-0.5">
                {SHEET_COLOR_PRESETS.map((preset) => {
                  const selected = sheetColor.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onChangeSheetColor(preset.hex);
                        setColorMenuOpen(false);
                      }}
                      className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs ${
                        selected
                          ? 'bg-[#EBF1FA] font-medium text-[#1B4F9C]'
                          : 'text-[#1A1A1A] hover:bg-[#F7F7F5]'
                      }`}
                    >
                      <span
                        className="h-4 w-4 shrink-0 rounded-full border border-black/20"
                        style={{ backgroundColor: preset.hex }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Zoom controls */}
      <div className="relative flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onZoomOut}
          disabled={zoom <= MIN_ZOOM}
          aria-label="Zoom out"
          title="Zoom out (Ctrl + -)"
          className="flex h-7 w-7 items-center justify-center rounded text-[#4A4A46] hover:bg-[#EFEFEB] disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          ref={zoomTriggerRef}
          type="button"
          onClick={() => {
            setColorMenuOpen(false);
            setZoomMenuOpen((v) => !v);
          }}
          aria-label={`Zoom level ${zoomPct}%, open zoom options`}
          aria-haspopup="dialog"
          aria-expanded={zoomMenuOpen}
          title="Choose exact zoom or preset"
          className={`flex h-7 min-w-[54px] items-center justify-center gap-0.5 rounded px-1.5 font-mono-num text-[11px] font-medium transition-colors ${
            zoomMenuOpen
              ? 'bg-[#EBF1FA] text-[#1B4F9C]'
              : 'text-[#1A1A1A] hover:bg-[#EFEFEB]'
          }`}
        >
          <span>{zoomPct}%</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>
        <button
          type="button"
          onClick={onZoomIn}
          disabled={zoom >= MAX_ZOOM}
          aria-label="Zoom in"
          title="Zoom in (Ctrl + +)"
          className="flex h-7 w-7 items-center justify-center rounded text-[#4A4A46] hover:bg-[#EFEFEB] disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onZoomFit}
          aria-label="Fit page to screen"
          title="Fit page (Ctrl + 0)"
          className="flex h-7 w-7 items-center justify-center rounded text-[#666662] hover:bg-[#EFEFEB] hover:text-[#1A1A1A]"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>

        {zoomMenuOpen && (
          <ZoomMenu
            zoom={zoom}
            onSetZoom={onSetZoom}
            onZoomFit={onZoomFit}
            onClose={() => setZoomMenuOpen(false)}
            triggerRef={zoomTriggerRef}
          />
        )}
      </div>
    </div>
  );
}
