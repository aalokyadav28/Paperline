import { useEffect, useState } from 'react';
import { Download, FileJson, Image as ImageIcon, Printer, X } from 'lucide-react';
import type { NoteDocument, PdfExportOptions } from '../types';
import { exportPagesToPdf, renderPageToDataUrl } from '../utils/canvasRenderer';
import { slugifyFilename } from '../utils/noteStore';

interface PrintPdfModalProps {
  open: boolean;
  note: NoteDocument;
  currentPageId: string;
  onClose: () => void;
  onTriggerBrowserPrint: (pageIds: string[], includePattern: boolean, orientationMode: PdfExportOptions['orientationMode']) => void;
}

export function PrintPdfModal({
  open,
  note,
  currentPageId,
  onClose,
  onTriggerBrowserPrint,
}: PrintPdfModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(note.pages.map((p) => p.id));
  const [orientationMode, setOrientationMode] = useState<PdfExportOptions['orientationMode']>('match');
  const [includePaperPattern, setIncludePaperPattern] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedIds(note.pages.map((p) => p.id));
    }
  }, [open, note.id, note.pages]);

  if (!open) return null;

  const togglePage = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const selectAll = () => setSelectedIds(note.pages.map((p) => p.id));
  const selectCurrent = () => setSelectedIds([currentPageId]);

  const handleDownloadPdf = () => {
    if (selectedIds.length === 0) return;
    setIsExporting(true);
    try {
      exportPagesToPdf(note.pages, slugifyFilename(note.title), {
        selectedPageIds: selectedIds,
        orientationMode,
        includePaperPattern,
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadPng = () => {
    const targetPage =
      note.pages.find((p) => p.id === currentPageId) ?? note.pages[0];
    if (!targetPage) return;
    const dataUrl = renderPageToDataUrl(targetPage, includePaperPattern, 2);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${slugifyFilename(note.title)}-page-${targetPage.order + 1}.png`;
    a.click();
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(note, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugifyFilename(note.title)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-pdf-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-[#E3E3DF] bg-white shadow-lg">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E3E3DF] px-5 py-4">
          <div>
            <h2 id="print-pdf-title" className="font-display text-base font-semibold text-[#1A1A1A]">
              Print & Export
            </h2>
            <p className="mt-0.5 text-xs text-[#666662]">
              Select pages and A4 layout options for {note.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close print dialog"
            className="flex h-8 w-8 items-center justify-center rounded-md text-[#666662] hover:bg-[#F3F3F0] hover:text-[#1A1A1A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-5 px-5 py-5">
          {/* Page Selection */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#1A1A1A]">
                Pages to include ({selectedIds.length} of {note.pages.length})
              </span>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={selectAll}
                  className="font-medium text-[#1B4F9C] hover:underline"
                >
                  All pages
                </button>
                <button
                  type="button"
                  onClick={selectCurrent}
                  className="font-medium text-[#666662] hover:text-[#1A1A1A] hover:underline"
                >
                  Current only
                </button>
              </div>
            </div>
            <ul className="mt-2 max-h-40 divide-y divide-[#EFEFEB] overflow-y-auto rounded-lg border border-[#E3E3DF]">
              {note.pages.map((p, idx) => {
                const checked = selectedIds.includes(p.id);
                const label = `Page ${idx + 1}`;
                const meta = `${p.layout === 'landscape' ? 'Landscape A4' : 'Portrait A4'} · ${p.paperStyle}`;
                return (
                  <li key={p.id}>
                    <label className="flex cursor-pointer items-center justify-between px-3 py-2.5 text-sm hover:bg-[#F7F7F5]">
                      <span className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePage(p.id)}
                          className="h-4 w-4 rounded border-[#CECEC8] accent-[#1B4F9C]"
                        />
                        <span className="font-medium text-[#1A1A1A]">{label}</span>
                      </span>
                      <span className="font-mono-num text-xs text-[#666662]">{meta}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Orientation */}
          <div>
            <span className="text-xs font-semibold text-[#1A1A1A]">PDF orientation</span>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'match', label: 'Match page' },
                  { id: 'portrait', label: 'Portrait A4' },
                  { id: 'landscape', label: 'Landscape A4' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOrientationMode(opt.id)}
                  className={`rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                    orientationMode === opt.id
                      ? 'border-[#1B4F9C] bg-[#EBF1FA] text-[#1B4F9C]'
                      : 'border-[#E3E3DF] bg-white text-[#4A4A46] hover:bg-[#F7F7F5]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Paper background toggle */}
          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#E3E3DF] px-3.5 py-2.5">
            <div>
              <span className="text-xs font-semibold text-[#1A1A1A]">Include paper lines & grid</span>
              <p className="text-[11px] text-[#666662]">
                Turn off to export notes on a clean white A4 sheet
              </p>
            </div>
            <input
              type="checkbox"
              checked={includePaperPattern}
              onChange={(e) => setIncludePaperPattern(e.target.checked)}
              className="h-4 w-4 accent-[#1B4F9C]"
            />
          </label>

          {/* Secondary formats */}
          <div className="flex flex-wrap items-center gap-2 border-t border-[#EFEFEB] pt-4">
            <button
              type="button"
              onClick={handleDownloadPng}
              className="flex items-center gap-1.5 rounded-md border border-[#E3E3DF] bg-white px-3 py-1.5 text-xs font-medium text-[#1A1A1A] hover:bg-[#F7F7F5]"
            >
              <ImageIcon className="h-3.5 w-3.5 text-[#666662]" />
              Current page as PNG
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="flex items-center gap-1.5 rounded-md border border-[#E3E3DF] bg-white px-3 py-1.5 text-xs font-medium text-[#1A1A1A] hover:bg-[#F7F7F5]"
            >
              <FileJson className="h-3.5 w-3.5 text-[#666662]" />
              Save backup (.json)
            </button>
          </div>
        </div>

        {/* Footer primary actions */}
        <div className="flex items-center justify-end gap-2 border-t border-[#E3E3DF] bg-[#F7F7F5] px-5 py-3.5 rounded-b-xl">
          <button
            type="button"
            onClick={() => onTriggerBrowserPrint(selectedIds, includePaperPattern, orientationMode)}
            disabled={selectedIds.length === 0}
            className="flex items-center gap-2 rounded-md border border-[#CECEC8] bg-white px-3.5 py-2 text-xs font-medium text-[#1A1A1A] hover:bg-[#EFEFEB] disabled:opacity-40"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={selectedIds.length === 0 || isExporting}
            className="flex items-center gap-2 rounded-md bg-[#1B4F9C] px-4 py-2 text-xs font-medium text-white hover:bg-[#164080] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            {isExporting ? 'Generating...' : 'Download PDF'}
          </button>
        </div>
      </div>
    </div>
  );
}
