import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBlankNote,
  createBlankPage,
  createHistory,
  deletePageFromNote,
  duplicatePage,
  filterNotes,
  getNotePreview,
  isDarkSheetColor,
  pushHistory,
  redoHistory,
  slugifyFilename,
  undoHistory,
  validateAndNormalizeImportedNote,
} from './noteStore';

test('createBlankNote initializes with matching layout and paper style', () => {
  const note = createBlankNote('Design Spec', 'landscape', 'grid', '2026-12-26T00:00:00.000Z');
  assert.equal(note.title, 'Design Spec');
  assert.equal(note.layout, 'landscape');
  assert.equal(note.paperStyle, 'grid');
  assert.equal(note.pages.length, 1);
  assert.equal(note.pages[0].layout, 'landscape');
  assert.equal(note.pages[0].paperStyle, 'grid');
});

test('duplicatePage assigns fresh IDs without mutating the source page', () => {
  const src = createBlankPage(0, 'portrait', 'ruled', '2026-12-26T00:00:00.000Z');
  src.strokes.push({
    id: 'st_1',
    tool: 'pen',
    color: '#1A1A1A',
    size: 3,
    opacity: 1,
    points: [10, 20, 30, 40],
  });
  const copy = duplicatePage(src, 1);
  assert.notEqual(copy.id, src.id);
  assert.notEqual(copy.strokes[0].id, src.strokes[0].id);
  copy.strokes[0].points.push(50, 60);
  assert.equal(src.strokes[0].points.length, 4);
});

test('filterNotes respects pinned, layout filters, search text, and pin sorting', () => {
  const a = createBlankNote('Alpha Brief', 'portrait', 'ruled', '2026-12-26T01:00:00.000Z');
  const b = createBlankNote('Beta Sketch', 'landscape', 'dot', '2026-12-26T02:00:00.000Z');
  a.pinned = true;
  b.pages[0].textBlocks.push({
    id: 'tb1',
    x: 0,
    y: 0,
    width: 100,
    text: 'Quarterly roadmap',
    fontSize: 16,
    color: '#1A1A1A',
    bold: false,
    italic: false,
    align: 'left',
  });

  const all = filterNotes([a, b], '', 'all');
  assert.equal(all[0].id, a.id); // pinned first
  assert.equal(filterNotes([a, b], '', 'pinned').length, 1);
  assert.equal(filterNotes([a, b], '', 'landscape')[0].id, b.id);
  assert.equal(filterNotes([a, b], 'roadmap', 'all')[0].id, b.id);
});

test('getNotePreview falls back to stroke/shape summary when no text exists', () => {
  const empty = createBlankNote('Empty');
  assert.equal(getNotePreview(empty), 'Blank canvas');
  empty.pages[0].strokes.push({
    id: 'st1',
    tool: 'pen',
    color: '#000',
    size: 2,
    opacity: 1,
    points: [0, 0, 10, 10],
  });
  assert.equal(getNotePreview(empty), 'Sketch · 1 stroke');
});

test('undoHistory and redoHistory navigate cleanly and clear future on new push', () => {
  let h = createHistory(1);
  h = pushHistory(h, 2);
  h = pushHistory(h, 3);
  h = undoHistory(h);
  assert.equal(h.present, 2);
  h = redoHistory(h);
  assert.equal(h.present, 3);
  h = undoHistory(h);
  h = pushHistory(h, 99);
  assert.equal(h.present, 99);
  assert.equal(h.future.length, 0);
});

test('validateAndNormalizeImportedNote guards invalid inputs and generates clean IDs', () => {
  assert.equal(validateAndNormalizeImportedNote(null), null);
  assert.equal(validateAndNormalizeImportedNote({ title: 'No pages' }), null);
  const imported = validateAndNormalizeImportedNote({
    title: '  My Imported Note  ',
    layout: 'invalid_layout',
    paperStyle: 'dot',
    pages: [{ bodyText: 'Hello', strokes: [], shapes: [], textBlocks: [] }],
  });
  assert.ok(imported);
  assert.equal(imported.title, 'My Imported Note');
  assert.equal(imported.layout, 'portrait');
  assert.equal(imported.paperStyle, 'dot');
});

test('slugifyFilename returns clean lowercase hyphenated name', () => {
  assert.equal(slugifyFilename('Q1 Product Plan (A4)!'), 'q1-product-plan-a4');
  assert.equal(slugifyFilename('   '), 'paperline-note');
});

test('deletePageFromNote removes target, re-indexes remaining pages, and refuses to delete the last page', () => {
  const p1 = createBlankPage(0, 'portrait', 'ruled');
  const p2 = createBlankPage(1, 'portrait', 'grid');
  const p3 = createBlankPage(2, 'landscape', 'blank');

  const res = deletePageFromNote([p1, p2, p3], p2.id);
  assert.equal(res.deleted, true);
  assert.equal(res.pages.length, 2);
  assert.equal(res.pages[0].order, 0);
  assert.equal(res.pages[1].order, 1);
  assert.equal(res.nextIndex, 1);

  const single = deletePageFromNote([p1], p1.id);
  assert.equal(single.deleted, false);
  assert.equal(single.pages.length, 1);
});

test('isDarkSheetColor identifies light stationery tones vs dark slate paper', () => {
  assert.equal(isDarkSheetColor('#FFFFFF'), false);
  assert.equal(isDarkSheetColor('#FAF6EE'), false);
  assert.equal(isDarkSheetColor('#22262C'), true);
});
