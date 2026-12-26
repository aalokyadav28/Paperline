import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type { NoteDocument, NotePage, PageLayout, PaperStyle } from '../types';
import {
  MAX_BODY_TEXT_LENGTH,
  MAX_PAGES_PER_NOTE,
  MAX_SHAPES_PER_PAGE,
  MAX_STROKES_PER_PAGE,
  MAX_TEXT_BLOCKS_PER_PAGE,
  buildPreviewText,
  sanitizeId,
  sanitizeTitle,
} from '../utils/firestoreModel';
import { db, handleFirestoreError, OperationType } from './firebase';

const LOCAL_STORAGE_KEY = 'paperline.notes.v1';
const ACTIVE_NOTE_KEY = 'paperline.activeNoteId.v1';

export function loadLocalNotes(): NoteDocument[] | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed as NoteDocument[];
  } catch {
    return null;
  }
}

export function saveLocalNotes(notes: NoteDocument[]): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(notes));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadLocalActiveNoteId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_NOTE_KEY);
  } catch {
    return null;
  }
}

export function saveLocalActiveNoteId(id: string): void {
  try {
    window.localStorage.setItem(ACTIVE_NOTE_KEY, id);
  } catch {
    // Ignore
  }
}

function timestampToIso(val: unknown, fallback: string): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return fallback;
}

export async function ensureUserProfile(user: User): Promise<void> {
  const uid = sanitizeId(user.uid, 'user');
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        displayName: (user.displayName || user.email || 'Paperline User').slice(0, 120),
        email: (user.email || '').slice(0, 200),
        defaultLayout: 'portrait',
        defaultPaperStyle: 'ruled',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCloudNotes(uid: string): Promise<NoteDocument[]> {
  const notesPath = `users/${uid}/notes`;
  try {
    const notesQuery = query(
      collection(db, 'users', uid, 'notes'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50),
    );
    const notesSnap = await getDocs(notesQuery);
    const results: NoteDocument[] = [];

    for (const noteDoc of notesSnap.docs) {
      const data = noteDoc.data();
      const noteId = sanitizeId(noteDoc.id, 'note');
      const pagesPath = `users/${uid}/notes/${noteId}/pages`;
      let pages: NotePage[] = [];
      try {
        const pagesQuery = query(
          collection(db, 'users', uid, 'notes', noteId, 'pages'),
          where('ownerId', '==', uid),
          where('noteId', '==', noteId),
          orderBy('order', 'asc'),
          limit(MAX_PAGES_PER_NOTE),
        );
        const pagesSnap = await getDocs(pagesQuery);
        const fallbackIso = new Date().toISOString();
        pages = pagesSnap.docs.map((pDoc, idx) => {
          const pd = pDoc.data();
          return {
            id: sanitizeId(pDoc.id, 'pg'),
            order: typeof pd.order === 'number' ? pd.order : idx,
            layout: (pd.layout === 'landscape' ? 'landscape' : 'portrait') as PageLayout,
            paperStyle: (['blank', 'ruled', 'grid', 'dot'].includes(pd.paperStyle)
              ? pd.paperStyle
              : 'ruled') as PaperStyle,
            sheetColor:
              typeof pd.sheetColor === 'string' && pd.sheetColor.length <= 16
                ? pd.sheetColor
                : '#FFFFFF',
            bodyText: typeof pd.bodyText === 'string' ? pd.bodyText : '',
            strokes: Array.isArray(pd.strokes) ? pd.strokes : [],
            shapes: Array.isArray(pd.shapes) ? pd.shapes : [],
            textBlocks: Array.isArray(pd.textBlocks) ? pd.textBlocks : [],
            createdAt: timestampToIso(pd.createdAt, fallbackIso),
            updatedAt: timestampToIso(pd.updatedAt, fallbackIso),
          };
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, pagesPath);
      }

      const fallbackIso = new Date().toISOString();
      results.push({
        id: noteId,
        title: sanitizeTitle(typeof data.title === 'string' ? data.title : 'Untitled Note'),
        layout: (data.layout === 'landscape' ? 'landscape' : 'portrait') as PageLayout,
        paperStyle: (['blank', 'ruled', 'grid', 'dot'].includes(data.paperStyle)
          ? data.paperStyle
          : 'ruled') as PaperStyle,
        pinned: Boolean(data.pinned),
        pages,
        createdAt: timestampToIso(data.createdAt, fallbackIso),
        updatedAt: timestampToIso(data.updatedAt, fallbackIso),
      });
    }

    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, notesPath);
  }
}

export async function saveCloudNote(uid: string, note: NoteDocument): Promise<void> {
  const noteId = sanitizeId(note.id, 'note');
  const notePath = `users/${uid}/notes/${noteId}`;
  const noteRef = doc(db, 'users', uid, 'notes', noteId);

  const boundedPages = note.pages.slice(0, MAX_PAGES_PER_NOTE);
  const firstPage = boundedPages[0];
  const previewText = firstPage
    ? buildPreviewText(
        firstPage.bodyText,
        firstPage.textBlocks.map((tb) => tb.text),
      )
    : '';

  try {
    const existingSnap = await getDoc(noteRef);
    const batch = writeBatch(db);

    if (existingSnap.exists()) {
      batch.update(noteRef, {
        title: sanitizeTitle(note.title),
        layout: note.layout,
        paperStyle: note.paperStyle,
        pinned: Boolean(note.pinned),
        pageCount: Math.max(1, boundedPages.length),
        previewText,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(noteRef, {
        id: noteId,
        ownerId: uid,
        title: sanitizeTitle(note.title),
        layout: note.layout,
        paperStyle: note.paperStyle,
        pinned: Boolean(note.pinned),
        pageCount: Math.max(1, boundedPages.length),
        previewText,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (let idx = 0; idx < boundedPages.length; idx++) {
      const page = boundedPages[idx];
      const pageId = sanitizeId(page.id, 'pg');
      const pageRef = doc(db, 'users', uid, 'notes', noteId, 'pages', pageId);
      const pageSnap = await getDoc(pageRef);

      const sanitizedStrokes = page.strokes.slice(0, MAX_STROKES_PER_PAGE).map((s) => ({
        id: sanitizeId(s.id, 'st'),
        tool: s.tool,
        color: s.color,
        size: s.size,
        opacity: s.opacity,
        points: s.points.slice(0, 1200),
      }));

      const sanitizedShapes = page.shapes.slice(0, MAX_SHAPES_PER_PAGE).map((sh) => ({
        id: sanitizeId(sh.id, 'sh'),
        kind: sh.kind,
        x: sh.x,
        y: sh.y,
        width: sh.width,
        height: sh.height,
        color: sh.color,
        fillColor: sh.fillColor ?? '',
        strokeWidth: sh.strokeWidth,
        label: sh.label ?? '',
      }));

      const sanitizedTextBlocks = page.textBlocks.slice(0, MAX_TEXT_BLOCKS_PER_PAGE).map((tb) => ({
        id: sanitizeId(tb.id, 'tb'),
        x: tb.x,
        y: tb.y,
        width: tb.width,
        text: tb.text.slice(0, 4000),
        fontSize: tb.fontSize,
        color: tb.color,
        bold: Boolean(tb.bold),
        italic: Boolean(tb.italic),
        align: tb.align,
      }));

      if (pageSnap.exists()) {
        batch.update(pageRef, {
          order: idx,
          layout: page.layout,
          paperStyle: page.paperStyle,
          sheetColor: (page.sheetColor || '#FFFFFF').slice(0, 16),
          bodyText: page.bodyText.slice(0, MAX_BODY_TEXT_LENGTH),
          strokes: sanitizedStrokes,
          shapes: sanitizedShapes,
          textBlocks: sanitizedTextBlocks,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(pageRef, {
          id: pageId,
          ownerId: uid,
          noteId,
          order: idx,
          layout: page.layout,
          paperStyle: page.paperStyle,
          sheetColor: (page.sheetColor || '#FFFFFF').slice(0, 16),
          bodyText: page.bodyText.slice(0, MAX_BODY_TEXT_LENGTH),
          strokes: sanitizedStrokes,
          shapes: sanitizedShapes,
          textBlocks: sanitizedTextBlocks,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, notePath);
  }
}

export async function deleteCloudNote(uid: string, note: NoteDocument): Promise<void> {
  const noteId = sanitizeId(note.id, 'note');
  const notePath = `users/${uid}/notes/${noteId}`;
  try {
    for (const page of note.pages) {
      const pageId = sanitizeId(page.id, 'pg');
      await deleteDoc(doc(db, 'users', uid, 'notes', noteId, 'pages', pageId));
    }
    await deleteDoc(doc(db, 'users', uid, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, notePath);
  }
}
