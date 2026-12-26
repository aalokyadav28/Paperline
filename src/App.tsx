import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Check, FilePlus2, Minus, PanelLeft, Plus, Printer, Save } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InkToolbar } from './components/InkToolbar';
import { NoteCanvas } from './components/NoteCanvas';
import { PageFooterBar } from './components/PageFooterBar';
import { PrintPdfModal } from './components/PrintPdfModal';
import { Sidebar } from './components/Sidebar';
import { ZoomMenu } from './components/ZoomMenu';
import { SEED_NOTES } from './data/seedNotes';
import { auth, googleProvider } from './lib/firebase';
import {
  deleteCloudNote,
  ensureUserProfile,
  fetchCloudNotes,
  loadLocalActiveNoteId,
  loadLocalNotes,
  saveCloudNote,
  saveLocalActiveNoteId,
  saveLocalNotes,
} from './lib/notesSync';
import type {
  NoteDocument,
  NotePage,
  PageLayout,
  PaperStyle,
  PdfExportOptions,
  ToolMode,
  ToolSettings,
} from './types';
import { renderPageToDataUrl } from './utils/canvasRenderer';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  clampZoom,
  computeFitZoom,
  computeWheelZoom,
  getPageDimensions,
  stepZoom,
} from './utils/geometry';
import {
  createBlankNote,
  createBlankPage,
  createHistory,
  deletePageFromNote,
  duplicatePage,
  pushHistory,
  redoHistory,
  undoHistory,
  validateAndNormalizeImportedNote,
  type HistoryStack,
} from './utils/noteStore';

const DEFAULT_SETTINGS: ToolSettings = {
  penColor: '#1A1A1A',
  penSize: 3,
  sketchColor: '#1B4F9C',
  sketchSize: 2.5,
  highlighterColor: '#FDE047',
  highlighterSize: 22,
  laserColor: '#EF4444',
  laserSize: 10,
  textFontSize: 16,
  textColor: '#1A1A1A',
  textBold: false,
  textItalic: false,
  shapeKind: 'rect',
  shapeColor: '#1B4F9C',
  shapeStrokeWidth: 2,
  eraserMode: 'classic',
  eraserRadius: 18,
};

interface PrintSnapshotPage {
  id: string;
  layout: PageLayout;
  dataUrl: string;
}

function PaperlineWorkspace() {
  const [notes, setNotes] = useState<NoteDocument[]>(() => loadLocalNotes() ?? SEED_NOTES);
  const [activeNoteId, setActiveNoteId] = useState<string>(() => {
    const saved = loadLocalActiveNoteId();
    const initial = loadLocalNotes() ?? SEED_NOTES;
    return initial.some((n) => n.id === saved) ? (saved as string) : initial[0].id;
  });
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [tool, setTool] = useState<ToolMode>('pen');
  const [settings, setSettings] = useState<ToolSettings>(DEFAULT_SETTINGS);
  const [zoom, setZoom] = useState(0.85);
  const [quickZoomOpen, setQuickZoomOpen] = useState(false);
  const quickZoomTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [toolbarMinimized, setToolbarMinimized] = useState(false);
  const [toolbarPinnedOpen, setToolbarPinnedOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<'idle' | 'saved'>('idle');
  const [printPages, setPrintPages] = useState<PrintSnapshotPage[]>([]);

  // Auth & Cloud sync state
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [syncState, setSyncState] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');

  const deskRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const saveTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const activeNote = notes.find((n) => n.id === activeNoteId) ?? notes[0];
  const safePageIndex = Math.min(activePageIndex, Math.max(0, (activeNote?.pages.length ?? 1) - 1));
  const activePage = activeNote?.pages[safePageIndex];

  // Track responsive breakpoint for adaptive toolbar placement
  useEffect(() => {
    const onResize = () => setIsDesktop(window.innerWidth >= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Portrait sheets place toolbox on the LEFT side (desktop); Landscape sheets place toolbox ABOVE.
  const toolbarPlacement: 'left' | 'top' =
    isDesktop && activePage?.layout === 'portrait' ? 'left' : 'top';

  // Undo/Redo history per active page
  const [pageHistory, setPageHistory] = useState<HistoryStack<NotePage>>(() =>
    createHistory(activePage ?? createBlankPage(0)),
  );

  useEffect(() => {
    if (activePage) {
      setPageHistory(createHistory(activePage));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNoteId, safePageIndex]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => {
    saveLocalNotes(notes);
  }, [notes]);

  useEffect(() => {
    if (activeNote) saveLocalActiveNoteId(activeNote.id);
  }, [activeNote]);

  const handleZoomFit = useCallback(() => {
    const desk = deskRef.current;
    if (!desk || !activePage) return;
    const { width, height } = getPageDimensions(activePage.layout);
    const fit = computeFitZoom(desk.clientWidth, desk.clientHeight - 40, width, height, 64);
    setZoom(fit);
  }, [activePage]);

  useEffect(() => {
    const id = window.setTimeout(handleZoomFit, 60);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNote?.id, activePage?.layout, toolbarPlacement]);

  // Ctrl/Cmd + Mouse Wheel zoom directly while working on the sheet
  useEffect(() => {
    const desk = deskRef.current;
    if (!desk) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setZoom((z) => computeWheelZoom(z, e.deltaY));
      }
    };
    desk.addEventListener('wheel', onWheel, { passive: false });
    return () => desk.removeEventListener('wheel', onWheel);
  }, []);

  // Scroll spy to update active Page indicator smoothly as user scrolls through pages
  const handleDeskScroll = () => {
    const desk = deskRef.current;
    if (!desk || !activeNote) return;
    const deskRect = desk.getBoundingClientRect();
    const centerLine = deskRect.top + deskRect.height * 0.42;

    let closestIdx = safePageIndex;
    let closestDist = Infinity;

    activeNote.pages.forEach((pg, idx) => {
      const el = pageRefs.current.get(pg.id);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const mid = r.top + r.height / 2;
      const dist = Math.abs(mid - centerLine);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = idx;
      }
    });

    if (closestIdx !== safePageIndex) {
      setActivePageIndex(closestIdx);
    }
  };

  const scrollToPage = useCallback(
    (index: number) => {
      const target = activeNote.pages[index];
      if (!target) return;
      setActivePageIndex(index);
      window.setTimeout(() => {
        const el = pageRefs.current.get(target.id);
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 30);
    },
    [activeNote.pages],
  );

  // Firebase Auth & cloud notes sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
      if (!currentUser) {
        setSyncState('local');
        return;
      }
      setSyncState('syncing');
      try {
        await ensureUserProfile(currentUser);
        const cloud = await fetchCloudNotes(currentUser.uid);
        if (cloud.length > 0) {
          setNotes(cloud);
          setActiveNoteId(cloud[0].id);
          setActivePageIndex(0);
          setSyncState('synced');
        } else {
          setSyncState('synced');
        }
      } catch {
        setSyncState('error');
      }
    });
    return unsub;
  }, []);

  const scheduleCloudSave = useCallback(
    (noteToSave: NoteDocument) => {
      if (!user) return;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      setSyncState('syncing');
      saveTimerRef.current = window.setTimeout(async () => {
        try {
          await saveCloudNote(user.uid, noteToSave);
          setSyncState('synced');
        } catch {
          setSyncState('error');
        }
      }, 1500);
    },
    [user],
  );

  const mutateActiveNote = useCallback(
    (updater: (note: NoteDocument) => NoteDocument) => {
      setNotes((prev) => {
        let updated: NoteDocument | null = null;
        const nextList = prev.map((n) => {
          if (n.id !== activeNoteId) return n;
          updated = updater(n);
          return updated;
        });
        if (updated) scheduleCloudSave(updated);
        return nextList;
      });
    },
    [activeNoteId, scheduleCloudSave],
  );

  const commitPageChangeFor = useCallback(
    (pageIndex: number, updater: (prev: NotePage) => NotePage) => {
      const targetPage = activeNote?.pages[pageIndex];
      if (!targetPage) return;
      const nextPage = updater(targetPage);
      if (pageIndex === safePageIndex) {
        setPageHistory((h) => pushHistory(h, nextPage));
      } else {
        setActivePageIndex(pageIndex);
        setPageHistory(pushHistory(createHistory(targetPage), nextPage));
      }
      mutateActiveNote((note) => ({
        ...note,
        pages: note.pages.map((p, idx) => (idx === pageIndex ? nextPage : p)),
        updatedAt: new Date().toISOString(),
      }));
    },
    [activeNote, safePageIndex, mutateActiveNote],
  );

  const updatePageSilentFor = useCallback(
    (pageIndex: number, updater: (prev: NotePage) => NotePage) => {
      mutateActiveNote((note) => ({
        ...note,
        pages: note.pages.map((p, idx) => (idx === pageIndex ? updater(p) : p)),
        updatedAt: new Date().toISOString(),
      }));
    },
    [mutateActiveNote],
  );

  const handleUndo = useCallback(() => {
    setPageHistory((h) => {
      if (h.past.length === 0) return h;
      const next = undoHistory(h);
      mutateActiveNote((note) => ({
        ...note,
        pages: note.pages.map((p, idx) => (idx === safePageIndex ? next.present : p)),
        updatedAt: new Date().toISOString(),
      }));
      return next;
    });
  }, [safePageIndex, mutateActiveNote]);

  const handleRedo = useCallback(() => {
    setPageHistory((h) => {
      if (h.future.length === 0) return h;
      const next = redoHistory(h);
      mutateActiveNote((note) => ({
        ...note,
        pages: note.pages.map((p, idx) => (idx === safePageIndex ? next.present : p)),
        updatedAt: new Date().toISOString(),
      }));
      return next;
    });
  }, [safePageIndex, mutateActiveNote]);

  const handleCreateNote = useCallback(
    (layout: PageLayout) => {
      const fresh = createBlankNote('Untitled Note', layout, 'ruled');
      setNotes((prev) => [fresh, ...prev]);
      setActiveNoteId(fresh.id);
      setActivePageIndex(0);
      setTool('pen');
      setToolbarMinimized(false);
      if (window.innerWidth < 768) setSidebarOpen(false);
      scheduleCloudSave(fresh);
      showToast(`New ${layout === 'landscape' ? 'Landscape' : 'Portrait'} A4 canvas created`);
    },
    [scheduleCloudSave, showToast],
  );

  const handleNewCanvasPage = useCallback(() => {
    const newPage = createBlankPage(
      activeNote.pages.length,
      activePage?.layout ?? activeNote.layout,
      activePage?.paperStyle ?? activeNote.paperStyle,
      undefined,
      activePage?.sheetColor ?? '#FFFFFF',
    );
    const nextIdx = activeNote.pages.length;
    mutateActiveNote((note) => ({
      ...note,
      pages: [...note.pages, newPage],
      updatedAt: new Date().toISOString(),
    }));
    setActivePageIndex(nextIdx);
    window.setTimeout(() => {
      pageRefs.current.get(newPage.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
    showToast('Added blank A4 page');
  }, [activeNote, activePage, mutateActiveNote, showToast]);

  const handleDuplicatePage = useCallback(() => {
    if (!activePage) return;
    const copy = duplicatePage(activePage, activeNote.pages.length);
    const nextIdx = activeNote.pages.length;
    mutateActiveNote((note) => ({
      ...note,
      pages: [...note.pages, copy],
      updatedAt: new Date().toISOString(),
    }));
    setActivePageIndex(nextIdx);
    window.setTimeout(() => {
      pageRefs.current.get(copy.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
    showToast('Page duplicated');
  }, [activeNote.pages.length, activePage, mutateActiveNote, showToast]);

  const handleDeleteCurrentPage = useCallback(() => {
    if (!activePage) return;
    const res = deletePageFromNote(activeNote.pages, activePage.id);
    if (!res.deleted) {
      showToast('A note needs at least one page');
      return;
    }
    mutateActiveNote((note) => ({
      ...note,
      pages: res.pages,
      updatedAt: new Date().toISOString(),
    }));
    setActivePageIndex(res.nextIndex);
    showToast(`Deleted Page ${safePageIndex + 1}`);
  }, [activeNote.pages, activePage, mutateActiveNote, safePageIndex, showToast]);

  const handleSaveNow = useCallback(async () => {
    saveLocalNotes(notes);
    setSaveNotice('saved');
    window.setTimeout(() => setSaveNotice('idle'), 1800);
    if (user && activeNote) {
      setSyncState('syncing');
      try {
        await saveCloudNote(user.uid, activeNote);
        setSyncState('synced');
        showToast('Saved to cloud');
      } catch {
        setSyncState('error');
        showToast('Saved locally');
      }
    } else {
      showToast('Saved locally');
    }
  }, [notes, user, activeNote, showToast]);

  const handleTogglePin = (id: string) => {
    setNotes((prev) =>
      prev.map((n) => {
        if (n.id !== id) return n;
        const updated = { ...n, pinned: !n.pinned, updatedAt: new Date().toISOString() };
        scheduleCloudSave(updated);
        return updated;
      }),
    );
  };

  const handleDeleteNote = (id: string) => {
    const target = notes.find((n) => n.id === id);
    if (user && target) {
      void deleteCloudNote(user.uid, target).catch(() => {});
    }
    setNotes((prev) => {
      const remaining = prev.filter((n) => n.id !== id);
      if (remaining.length === 0) {
        const replacement = createBlankNote('Untitled Note', 'portrait', 'ruled');
        setActiveNoteId(replacement.id);
        setActivePageIndex(0);
        return [replacement];
      }
      if (id === activeNoteId) {
        setActiveNoteId(remaining[0].id);
        setActivePageIndex(0);
      }
      return remaining;
    });
    showToast('Note deleted');
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const imported = validateAndNormalizeImportedNote(parsed);
      if (!imported) {
        showToast('Invalid note backup file');
        return;
      }
      setNotes((prev) => [imported, ...prev]);
      setActiveNoteId(imported.id);
      setActivePageIndex(0);
      scheduleCloudSave(imported);
      showToast(`Imported "${imported.title}"`);
    } catch {
      showToast('Could not read JSON file');
    }
  };

  const handleClearPage = () => {
    commitPageChangeFor(safePageIndex, (prev) => ({
      ...prev,
      bodyText: '',
      strokes: [],
      shapes: [],
      textBlocks: [],
      updatedAt: new Date().toISOString(),
    }));
    showToast('Page cleared');
  };

  const handleChangeLayout = (layout: PageLayout) => {
    mutateActiveNote((note) => ({
      ...note,
      layout,
      pages: note.pages.map((p, idx) =>
        idx === safePageIndex ? { ...p, layout, updatedAt: new Date().toISOString() } : p,
      ),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleChangePaperStyle = (paperStyle: PaperStyle) => {
    mutateActiveNote((note) => ({
      ...note,
      paperStyle,
      pages: note.pages.map((p, idx) =>
        idx === safePageIndex ? { ...p, paperStyle, updatedAt: new Date().toISOString() } : p,
      ),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleChangeSheetColor = (sheetColor: string) => {
    mutateActiveNote((note) => ({
      ...note,
      pages: note.pages.map((p, idx) =>
        idx === safePageIndex ? { ...p, sheetColor, updatedAt: new Date().toISOString() } : p,
      ),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleTriggerBrowserPrint = (
    pageIds: string[],
    includePattern: boolean,
    orientationMode: PdfExportOptions['orientationMode'],
  ) => {
    const selected = activeNote.pages.filter((p) => pageIds.includes(p.id));
    if (selected.length === 0) return;

    const snapshots = selected.map((p) => ({
      id: p.id,
      layout: orientationMode === 'match' ? p.layout : orientationMode,
      dataUrl: renderPageToDataUrl(p, includePattern, 2),
    }));
    setPrintPages(snapshots);
    setPrintOpen(false);
    window.setTimeout(() => {
      window.print();
    }, 180);
  };

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in with Google');
    } catch {
      showToast('Sign-in was canceled');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    showToast('Signed out');
  };

  // Global keyboard shortcuts (including zoom +/-/0 and Temp Highlight L)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveNow();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setPrintOpen(true);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        setZoom((z) => stepZoom(z, 1));
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === '-') {
        e.preventDefault();
        setZoom((z) => stepZoom(z, -1));
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === '0') {
        e.preventDefault();
        handleZoomFit();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === '1') {
        e.preventDefault();
        setZoom(1);
        return;
      }
      if (isTyping) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'v') setTool('select');
      else if (key === 'p') setTool('pen');
      else if (key === 's') setTool('sketch');
      else if (key === 'h') setTool('highlighter');
      else if (key === 'l') setTool('laser');
      else if (key === 't') setTool('text');
      else if (key === 'r') setTool('shape');
      else if (key === 'e') setTool('eraser');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRedo, handleSaveNow, handleUndo, handleZoomFit]);

  const toolbarElement = (
    <InkToolbar
      placement={toolbarPlacement}
      tool={tool}
      onSelectTool={setTool}
      settings={settings}
      onUpdateSettings={(partial) => setSettings((prev) => ({ ...prev, ...partial }))}
      canUndo={pageHistory.past.length > 0}
      canRedo={pageHistory.future.length > 0}
      onUndo={handleUndo}
      onRedo={handleRedo}
      onClearPage={handleClearPage}
      minimized={toolbarMinimized}
      onSetMinimized={setToolbarMinimized}
      pinnedOpen={toolbarPinnedOpen}
      onTogglePinnedOpen={() => setToolbarPinnedOpen((p) => !p)}
    />
  );

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#ECEEF1]">
      <Sidebar
        open={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
        notes={notes}
        activeNoteId={activeNote.id}
        onSelectNote={(id) => {
          setActiveNoteId(id);
          setActivePageIndex(0);
          if (deskRef.current) deskRef.current.scrollTop = 0;
          if (window.innerWidth < 768) setSidebarOpen(false);
        }}
        onCreateNote={handleCreateNote}
        onTogglePin={handleTogglePin}
        onDeleteNote={handleDeleteNote}
        onImportJson={handleImportJson}
        user={user}
        authLoading={authLoading}
        syncState={syncState}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      {/* Main editor column */}
      <div className="no-print flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#E3E3DF] bg-[#F7F7F5] px-4">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle notes sidebar"
              title="Toggle sidebar"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#4A4A46] hover:bg-[#EFEFEB] hover:text-[#1A1A1A]"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <input
              type="text"
              aria-label="Note title"
              value={activeNote.title}
              onChange={(e) =>
                mutateActiveNote((note) => ({
                  ...note,
                  title: e.target.value,
                  updatedAt: new Date().toISOString(),
                }))
              }
              onBlur={(e) => {
                if (!e.target.value.trim()) {
                  mutateActiveNote((note) => ({ ...note, title: 'Untitled Note' }));
                }
              }}
              className="min-w-0 flex-1 truncate rounded bg-transparent px-1.5 py-1 font-display text-[15px] font-semibold text-[#1A1A1A] hover:bg-[#EFEFEB]/70 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1B4F9C]"
            />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleNewCanvasPage}
              className="hidden items-center gap-1.5 rounded-md border border-[#CECEC8] bg-white px-3 py-1.5 text-xs font-medium text-[#1A1A1A] hover:bg-[#EFEFEB] sm:flex whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="h-3.5 w-3.5 text-[#666662]" />
              New Canvas
            </button>

            <button
              type="button"
              onClick={handleSaveNow}
              className="flex items-center gap-1.5 rounded-md border border-[#CECEC8] bg-white px-3 py-1.5 text-xs font-medium text-[#1A1A1A] hover:bg-[#EFEFEB] whitespace-nowrap shrink-0"
            >
              {saveNotice === 'saved' ? (
                <Check className="h-3.5 w-3.5 text-[#1E6B45]" />
              ) : (
                <Save className="h-3.5 w-3.5 text-[#666662]" />
              )}
              <span>{saveNotice === 'saved' ? 'Saved' : 'Save'}</span>
            </button>

            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="flex items-center gap-1.5 rounded-md bg-[#1B4F9C] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#164080] whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print / PDF</span>
            </button>
          </div>
        </header>

        {/* Adaptive workspace body: Left rail in Portrait mode, Top bar in Landscape mode */}
        <div
          className={`relative flex min-h-0 flex-1 overflow-hidden ${
            toolbarPlacement === 'left' ? 'flex-row' : 'flex-col'
          }`}
        >
          {toolbarElement}

          {/* Scrollable continuous document desk */}
          <main
            ref={deskRef}
            onScroll={handleDeskScroll}
            className="desk-scrollbar relative flex-1 overflow-y-scroll overflow-x-auto bg-[#ECEEF1]"
          >
            <div className="mx-auto flex min-h-full min-w-full w-fit flex-col items-center gap-8 px-4 pb-24 pt-5 sm:px-8">
              {activeNote.pages.map((pg, idx) => (
                <NoteCanvas
                  key={pg.id}
                  page={pg}
                  pageNumber={idx + 1}
                  totalPages={activeNote.pages.length}
                  isActivePage={idx === safePageIndex}
                  onActivatePage={() => setActivePageIndex(idx)}
                  zoom={zoom}
                  tool={tool}
                  settings={settings}
                  onUpdateSettings={(partial) =>
                    setSettings((prev) => ({ ...prev, ...partial }))
                  }
                  onStartDraw={() => {
                    if (!toolbarPinnedOpen && !toolbarMinimized) {
                      setToolbarMinimized(true);
                    }
                  }}
                  onCommitPage={(updater) => commitPageChangeFor(idx, updater)}
                  onUpdatePageSilent={(updater) => updatePageSilentFor(idx, updater)}
                  registerRef={(el) => {
                    if (el) pageRefs.current.set(pg.id, el);
                    else pageRefs.current.delete(pg.id);
                  }}
                />
              ))}
            </div>
          </main>

          {/* Compact floating zoom pill directly over sheet corner for effortless zooming */}
          <div
            aria-label="Quick sheet zoom"
            className="pointer-events-auto absolute bottom-3 right-5 z-10 flex items-center gap-0.5 rounded-lg border border-[#E3E3DF] bg-white/95 p-1 shadow-[0_2px_10px_rgba(16,24,40,0.08)] backdrop-blur-sm"
          >
            <button
              type="button"
              onClick={() => setZoom((z) => stepZoom(z, -1))}
              disabled={zoom <= MIN_ZOOM}
              aria-label="Quick zoom out"
              className="flex h-6 w-6 items-center justify-center rounded text-[#4A4A46] hover:bg-[#F3F3F0] disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              ref={quickZoomTriggerRef}
              type="button"
              onClick={() => setQuickZoomOpen((v) => !v)}
              aria-label={`Quick zoom level ${Math.round(zoom * 100)}%, open zoom options`}
              aria-haspopup="dialog"
              aria-expanded={quickZoomOpen}
              title="Adjust zoom slider or preset"
              className={`min-w-[44px] rounded px-1.5 py-0.5 font-mono-num text-[11px] font-medium transition-colors ${
                quickZoomOpen
                  ? 'bg-[#EBF1FA] text-[#1B4F9C]'
                  : 'text-[#1A1A1A] hover:bg-[#F3F3F0]'
              }`}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => stepZoom(z, 1))}
              disabled={zoom >= MAX_ZOOM}
              aria-label="Quick zoom in"
              className="flex h-6 w-6 items-center justify-center rounded text-[#4A4A46] hover:bg-[#F3F3F0] disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>

            {quickZoomOpen && (
              <ZoomMenu
                zoom={zoom}
                onSetZoom={(z) => setZoom(clampZoom(z))}
                onZoomFit={handleZoomFit}
                onClose={() => setQuickZoomOpen(false)}
                triggerRef={quickZoomTriggerRef}
              />
            )}
          </div>
        </div>

        {/* Bottom page, layout, sheet color & zoom bar */}
        {activePage && (
          <PageFooterBar
            pageIndex={safePageIndex}
            pageCount={activeNote.pages.length}
            layout={activePage.layout}
            paperStyle={activePage.paperStyle}
            sheetColor={activePage.sheetColor || '#FFFFFF'}
            zoom={zoom}
            onPrevPage={() => scrollToPage(Math.max(0, safePageIndex - 1))}
            onNextPage={() =>
              scrollToPage(Math.min(activeNote.pages.length - 1, safePageIndex + 1))
            }
            onAddPage={handleNewCanvasPage}
            onDuplicatePage={handleDuplicatePage}
            onDeletePage={handleDeleteCurrentPage}
            onChangeLayout={handleChangeLayout}
            onChangePaperStyle={handleChangePaperStyle}
            onChangeSheetColor={handleChangeSheetColor}
            onSetZoom={(z) => setZoom(clampZoom(z))}
            onZoomIn={() => setZoom((z) => stepZoom(z, 1))}
            onZoomOut={() => setZoom((z) => stepZoom(z, -1))}
            onZoomFit={handleZoomFit}
          />
        )}
      </div>

      {/* Print & PDF Modal */}
      {activePage && (
        <PrintPdfModal
          open={printOpen}
          note={activeNote}
          currentPageId={activePage.id}
          onClose={() => setPrintOpen(false)}
          onTriggerBrowserPrint={handleTriggerBrowserPrint}
        />
      )}

      {/* Subtle transient confirmation toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print pointer-events-none fixed bottom-14 left-1/2 z-50 -translate-x-1/2 rounded-md bg-[#1A1A1A] px-3.5 py-2 text-xs font-medium text-white shadow-md"
        >
          {toast}
        </div>
      )}

      {/* Dedicated A4 Print Output */}
      <div className="print-only">
        {printPages.map((pg) => (
          <div
            key={pg.id}
            className="print-page"
            style={{
              width: pg.layout === 'landscape' ? '297mm' : '210mm',
              height: pg.layout === 'landscape' ? '210mm' : '297mm',
            }}
          >
            <img src={pg.dataUrl} alt="Printable note page" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PaperlineWorkspace />
    </ErrorBoundary>
  );
}
