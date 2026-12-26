import { useEffect, useRef, useState, type RefObject } from 'react';
import { Maximize2 } from 'lucide-react';
import { MAX_ZOOM, MIN_ZOOM, PDF_ZOOM_PRESETS, parseZoomPercent } from '../utils/geometry';

interface ZoomMenuProps {
  zoom: number;
  onSetZoom: (zoom: number) => void;
  onZoomFit: () => void;
  onClose: () => void;
  align?: 'right' | 'center';
  triggerRef?: RefObject<HTMLElement | null>;
}

export function ZoomMenu({
  zoom,
  onSetZoom,
  onZoomFit,
  onClose,
  align = 'right',
  triggerRef,
}: ZoomMenuProps) {
  const pct = Math.round(zoom * 100);
  const [draft, setDraft] = useState(String(pct));
  const menuRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(String(pct));
  }, [pct]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        !(triggerRef?.current && triggerRef.current.contains(target))
      ) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, triggerRef]);

  const commitDraft = () => {
    const next = parseZoomPercent(draft);
    if (next !== null) {
      onSetZoom(next);
      setDraft(String(Math.round(next * 100)));
    } else {
      setDraft(String(pct));
    }
  };

  const minPct = Math.round(MIN_ZOOM * 100);
  const maxPct = Math.round(MAX_ZOOM * 100);

  return (
    <div
      ref={menuRef}
      role="dialog"
      aria-label="Zoom options"
      className={`absolute bottom-full z-30 mb-2 w-56 rounded-lg border border-[#E3E3DF] bg-white p-2.5 shadow-[0_8px_24px_rgba(16,24,40,0.12)] ${
        align === 'right' ? 'right-0' : 'left-1/2 -translate-x-1/2'
      }`}
    >
      {/* Direct exact percentage input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          commitDraft();
          inputRef.current?.blur();
        }}
        className="mb-2 flex items-center gap-2"
      >
        <label className="text-[11px] font-medium text-[#666662]" htmlFor="zoom-exact-input">
          Zoom
        </label>
        <div className="flex flex-1 items-center rounded-md border border-[#E3E3DF] bg-[#F7F7F5] px-2 focus-within:border-[#1B4F9C] focus-within:bg-white">
          <input
            ref={inputRef}
            id="zoom-exact-input"
            type="text"
            inputMode="numeric"
            value={draft}
            onChange={(e) => setDraft(e.target.value.replace(/[^\d%]/g, ''))}
            onBlur={commitDraft}
            aria-label="Exact zoom percentage"
            className="w-full bg-transparent py-1 text-right font-mono-num text-xs text-[#1A1A1A] focus:outline-none"
          />
          <span className="ml-1 font-mono-num text-[11px] text-[#666662]">%</span>
        </div>
        <button
          type="button"
          onClick={() => {
            onZoomFit();
            onClose();
          }}
          title="Fit page (Ctrl + 0)"
          className="flex h-[26px] items-center gap-1 rounded-md border border-[#E3E3DF] bg-white px-2 text-[11px] font-medium text-[#1A1A1A] hover:bg-[#EFEFEB]"
        >
          <Maximize2 className="h-3 w-3 text-[#666662]" />
          Fit
        </button>
      </form>

      {/* Smooth 1% precision slider */}
      <div className="mb-2.5 px-0.5">
        <input
          type="range"
          min={minPct}
          max={maxPct}
          step={1}
          value={pct}
          aria-label="Smooth zoom slider"
          onChange={(e) => onSetZoom(Number(e.target.value) / 100)}
          className="h-1.5 w-full cursor-pointer accent-[#1B4F9C]"
        />
        <div className="relative mt-0.5 h-3.5 font-mono-num text-[10px] text-[#8E8E89]">
          <span className="absolute left-0">{minPct}%</span>
          <span
            className="absolute -translate-x-1/2"
            style={{ left: `${((100 - minPct) / (maxPct - minPct)) * 100}%` }}
          >
            100%
          </span>
          <span className="absolute right-0">{maxPct}%</span>
        </div>
      </div>

      {/* Classic PDF zoom preset grid */}
      <div className="h-px w-full bg-[#EFEFEB]" aria-hidden="true" />
      <div className="mt-2 grid grid-cols-3 gap-1" role="group" aria-label="Zoom presets">
        {PDF_ZOOM_PRESETS.map((preset) => {
          const active = pct === preset;
          return (
            <button
              key={preset}
              type="button"
              aria-pressed={active}
              onClick={() => {
                onSetZoom(preset / 100);
                onClose();
              }}
              className={`rounded px-1.5 py-1 font-mono-num text-[11px] font-medium transition-colors ${
                active
                  ? 'bg-[#EBF1FA] text-[#1B4F9C]'
                  : 'text-[#4A4A46] hover:bg-[#F3F3F0] hover:text-[#1A1A1A]'
              }`}
            >
              {preset}%
            </button>
          );
        })}
      </div>
    </div>
  );
}
