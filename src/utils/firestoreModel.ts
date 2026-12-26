// Constants synchronized verbatim with firebase-blueprint.json & firestore.rules
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const MAX_ID_LENGTH = 128;
export const MAX_TITLE_LENGTH = 160;
export const MAX_PREVIEW_LENGTH = 320;
export const MAX_BODY_TEXT_LENGTH = 12000;
export const MAX_STROKES_PER_PAGE = 200;
export const MAX_SHAPES_PER_PAGE = 100;
export const MAX_TEXT_BLOCKS_PER_PAGE = 60;
export const MAX_PAGES_PER_NOTE = 50;

export function sanitizeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, MAX_ID_LENGTH);
  return cleaned.length > 0 ? cleaned : `${fallbackPrefix}_${Date.now().toString(36)}`;
}

export function sanitizeTitle(raw: string): string {
  const trimmed = raw.trim().slice(0, MAX_TITLE_LENGTH);
  return trimmed.length > 0 ? trimmed : 'Untitled Note';
}

export function buildPreviewText(bodyText: string, textBlockTexts: string[]): string {
  const combined = [bodyText.trim(), ...textBlockTexts.map((t) => t.trim())]
    .filter(Boolean)
    .join(' · ')
    .replace(/\s+/g, ' ');
  return combined.slice(0, MAX_PREVIEW_LENGTH);
}
