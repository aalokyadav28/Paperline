import { useRef, useState } from 'react';
import {
  FileUp,
  LogIn,
  LogOut,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { NoteDocument, PageLayout, SidebarFilter } from '../types';
import { filterNotes, formatRelativeTime, getNotePreview } from '../utils/noteStore';

interface SidebarProps {
  open: boolean;
  onCloseMobile: () => void;
  notes: NoteDocument[];
  activeNoteId: string;
  onSelectNote: (id: string) => void;
  onCreateNote: (layout: PageLayout) => void;
  onTogglePin: (id: string) => void;
  onDeleteNote: (id: string) => void;
  onImportJson: (file: File) => void;
  user: User | null;
  authLoading: boolean;
  syncState: 'local' | 'syncing' | 'synced' | 'error';
  onSignIn: () => void;
  onSignOut: () => void;
}

const FILTER_OPTIONS: { id: SidebarFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pinned', label: 'Pinned' },
  { id: 'portrait', label: 'Portrait' },
  { id: 'landscape', label: 'Landscape' },
];

export function Sidebar({
  open,
  onCloseMobile,
  notes,
  activeNoteId,
  onSelectNote,
  onCreateNote,
  onTogglePin,
  onDeleteNote,
  onImportJson,
  user,
  authLoading,
  syncState,
  onSignIn,
  onSignOut,
}: SidebarProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SidebarFilter>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showNewMenu, setShowNewMenu] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const visibleNotes = filterNotes(notes, query, filter);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportJson(file);
      e.target.value = '';
    }
  };

  return (
    <>
      {open && (
        <div
          className="no-print fixed inset-0 z-30 bg-black/20 md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Notes sidebar"
        className={`no-print fixed inset-y-0 left-0 z-40 flex w-[272px] shrink-0 flex-col border-r border-[#E3E3DF] bg-[#F7F7F5] transition-transform duration-200 ease-out md:static md:z-auto md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full md:hidden'
        }`}
      >
        {/* Brand row */}
        <div className="flex h-14 items-center justify-between border-b border-[#E3E3DF] px-4">
          <span className="font-display text-[17px] font-bold tracking-tight text-[#1A1A1A] whitespace-nowrap shrink-0">
            Paperline
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Import backup (.json)"
              aria-label="Import note backup"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[#666662] hover:bg-[#EFEFEB] hover:text-[#1A1A1A] focus-visible:outline-2 focus-visible:outline-[#1B4F9C]"
            >
              <FileUp className="h-4 w-4" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close sidebar"
              className="flex h-8 w-8 items-center justify-center rounded-md text-[#666662] hover:bg-[#EFEFEB] hover:text-[#1A1A1A] md:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* New Note + Search */}
        <div className="space-y-3 border-b border-[#E3E3DF] p-3">
          <div className="relative flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onCreateNote('portrait');
                setShowNewMenu(false);
              }}
              className="flex flex-1 items-center justify-center gap-2 rounded-md bg-[#1B4F9C] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#164080] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B4F9C] whitespace-nowrap"
            >
              <Plus className="h-4 w-4 shrink-0" />
              New Note
            </button>
            <button
              type="button"
              onClick={() => setShowNewMenu((v) => !v)}
              aria-label="Choose new note layout"
              aria-expanded={showNewMenu}
              className="flex h-9 items-center justify-center rounded-md border border-[#CECEC8] bg-white px-2.5 text-xs font-medium text-[#1A1A1A] hover:bg-[#EFEFEB] whitespace-nowrap shrink-0"
            >
              A4 ▾
            </button>
            {showNewMenu && (
              <div
                role="menu"
                className="absolute right-0 top-10 z-20 w-44 rounded-md border border-[#E3E3DF] bg-white p-1 shadow-sm"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onCreateNote('portrait');
                    setShowNewMenu(false);
                  }}
                  className="flex w-full items-center justify-between rounded px-2.5 py-2 text-left text-xs font-medium text-[#1A1A1A] hover:bg-[#F7F7F5]"
                >
                  <span>Portrait (A4)</span>
                  <span className="font-mono-num text-[11px] text-[#666662]">210×297</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onCreateNote('landscape');
                    setShowNewMenu(false);
                  }}
                  className="flex w-full items-center justify-between rounded px-2.5 py-2 text-left text-xs font-medium text-[#1A1A1A] hover:bg-[#F7F7F5]"
                >
                  <span>Landscape (A4)</span>
                  <span className="font-mono-num text-[11px] text-[#666662]">297×210</span>
                </button>
              </div>
            )}
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#666662]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search notes..."
              aria-label="Search notes"
              className="w-full rounded-md border border-[#E3E3DF] bg-white py-1.5 pl-8 pr-2.5 text-[13px] text-[#1A1A1A] placeholder:text-[#8A8A85] focus:border-[#1B4F9C] focus:outline-none"
            />
          </div>

          {/* Filter tabs */}
          <div
            role="tablist"
            aria-label="Filter notes"
            className="flex items-center gap-0.5 rounded-md bg-[#EFEFEB] p-0.5"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(opt.id)}
                  className={`flex-1 rounded px-1.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#1A1A1A] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-[#666662] hover:text-[#1A1A1A]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Notes list */}
        <nav aria-label="Saved notes" className="flex-1 overflow-y-auto px-2 py-2">
          {visibleNotes.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <p className="text-[13px] font-medium text-[#1A1A1A]">No matching notes</p>
              <p className="mt-1 text-xs text-[#666662]">
                {query ? 'Try a different search term.' : 'Create a new A4 canvas to begin.'}
              </p>
            </div>
          ) : (
            <ul className="space-y-0.5">
              {visibleNotes.map((note) => {
                const isActive = note.id === activeNoteId;
                const isConfirming = confirmDeleteId === note.id;
                const layoutLabel = note.layout === 'landscape' ? 'Landscape' : 'Portrait';
                const pageLabel =
                  note.pages.length === 1 ? '1 page' : `${note.pages.length} pages`;

                return (
                  <li key={note.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectNote(note.id);
                        setConfirmDeleteId(null);
                      }}
                      className={`w-full rounded-md px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#1B4F9C] ${
                        isActive
                          ? 'bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] ring-1 ring-[#E3E3DF]'
                          : 'hover:bg-[#EFEFEB]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 pr-12">
                        <span
                          className={`truncate text-[13px] font-semibold ${
                            isActive ? 'text-[#1B4F9C]' : 'text-[#1A1A1A]'
                          }`}
                        >
                          {note.title}
                        </span>
                        {note.pinned && !isActive && (
                          <Pin
                            className="mt-0.5 h-3 w-3 shrink-0 fill-[#C4841D] text-[#C4841D] group-hover:opacity-0"
                            aria-label="Pinned"
                          />
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#666662]">
                        {getNotePreview(note)}
                      </p>
                      <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#7D7D78] font-mono-num">
                        <span>{formatRelativeTime(note.updatedAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{layoutLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{pageLabel}</span>
                      </p>
                    </button>

                    {/* Row quick actions (pin / delete) */}
                    {isConfirming ? (
                      <div className="absolute right-2 top-2 flex items-center gap-1 rounded bg-white p-0.5 ring-1 ring-[#E3E3DF]">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteNote(note.id);
                            setConfirmDeleteId(null);
                          }}
                          aria-label={`Confirm delete ${note.title}`}
                          className="rounded bg-[#B42318] px-2 py-1 text-[11px] font-medium text-white hover:bg-[#912018]"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(null);
                          }}
                          aria-label="Cancel delete"
                          className="rounded px-1.5 py-1 text-[11px] text-[#666662] hover:bg-[#F7F7F5]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div
                        className={`absolute right-2 top-2 flex items-center gap-0.5 transition-opacity ${
                          isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onTogglePin(note.id);
                          }}
                          aria-label={note.pinned ? `Unpin ${note.title}` : `Pin ${note.title}`}
                          title={note.pinned ? 'Unpin' : 'Pin note'}
                          className="flex h-6 w-6 items-center justify-center rounded bg-white/90 text-[#666662] hover:bg-[#EFEFEB] hover:text-[#1A1A1A]"
                        >
                          <Pin className={`h-3 w-3 ${note.pinned ? 'fill-[#C4841D] text-[#C4841D]' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(note.id);
                          }}
                          aria-label={`Delete ${note.title}`}
                          title="Delete note"
                          className="flex h-6 w-6 items-center justify-center rounded bg-white/90 text-[#666662] hover:bg-[#FEE4E2] hover:text-[#B42318]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </nav>

        {/* Quiet account & save footer */}
        <div className="border-t border-[#E3E3DF] px-3 py-3">
          {authLoading ? (
            <p className="text-xs text-[#666662]">Checking account...</p>
          ) : user ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-[#1A1A1A]">
                  {user.displayName || user.email}
                </p>
                <p className="text-[11px] text-[#666662]">
                  {syncState === 'syncing'
                    ? 'Saving to cloud...'
                    : syncState === 'error'
                      ? 'Saved locally (cloud retry)'
                      : 'Cloud sync active'}
                </p>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#666662] hover:bg-[#EFEFEB] hover:text-[#1A1A1A]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#1A1A1A]">Local notebook</p>
                <p className="text-[11px] text-[#666662]">Sign in to sync across devices</p>
              </div>
              <button
                type="button"
                onClick={onSignIn}
                className="flex items-center gap-1.5 rounded-md border border-[#CECEC8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1A1A1A] hover:bg-[#EFEFEB] whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign in
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
