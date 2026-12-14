export const STORAGE_KEY = 'calltime-call-sheet-v1';

export const EMPTY_SHEET = {
  shootDate: '',
  location: '',
  generalCallTime: '',
  scenes: [],
  cast: [],
};

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function cleanList(value, fields) {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((item) => ({
    ...Object.fromEntries(
      fields.map((field) => [field, typeof item[field] === 'string' ? item[field] : '']),
    ),
    id: typeof item.id === 'string' && item.id ? item.id : createId(),
  }));
}

export function normalizeSheet(value) {
  if (!isRecord(value)) return null;
  return {
    shootDate: typeof value.shootDate === 'string' ? value.shootDate : '',
    location: typeof value.location === 'string' ? value.location : '',
    generalCallTime: typeof value.generalCallTime === 'string' ? value.generalCallTime : '',
    scenes: cleanList(value.scenes, ['number', 'description', 'time']),
    cast: cleanList(value.cast, ['name', 'character', 'callTime']),
  };
}

export function loadSheet() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return EMPTY_SHEET;
    return normalizeSheet(JSON.parse(stored)) || EMPTY_SHEET;
  } catch {
    return EMPTY_SHEET;
  }
}

export function sortScenes(scenes) {
  return scenes
    .map((scene, index) => ({ scene, index }))
    .sort((a, b) => (
      (a.scene.time || '99:99').localeCompare(b.scene.time || '99:99')
      || (a.scene.number || '').localeCompare(b.scene.number || '', undefined, { numeric: true, sensitivity: 'base' })
      || a.index - b.index
    ))
    .map(({ scene }) => scene);
}

export function sortCast(cast) {
  return cast
    .map((member, index) => ({ member, index }))
    .sort((a, b) => (
      (a.member.callTime || '99:99').localeCompare(b.member.callTime || '99:99')
      || (a.member.name || '').localeCompare(b.member.name || '', undefined, { sensitivity: 'base' })
      || a.index - b.index
    ))
    .map(({ member }) => member);
}

export function validateScene(scene) {
  if (!scene.number.trim() || !scene.description.trim() || !scene.time) {
    return 'Enter a scene number, description, and shooting time.';
  }
  return '';
}

export function validateCast(member) {
  if (!member.name.trim() || !member.character.trim() || !member.callTime) {
    return 'Enter a cast member, character, and individual call time.';
  }
  return '';
}

export function formatDate(value, options = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) {
  if (!value) return '';
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('en', options).format(date);
}

export function formatTime(value) {
  if (!value) return '';
  const [hours, minutes] = value.split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return value;
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(date);
}

export function createId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const MAX_SHARED_LENGTH = 12000;

function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

export function encodeSharedSheet(sheet) {
  const bytes = new TextEncoder().encode(JSON.stringify(sheet));
  if (bytes.length > MAX_SHARED_LENGTH * 3 / 4) {
    throw new Error('This call sheet is too large to share in a URL.');
  }
  const encoded = bytesToBase64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  if (encoded.length > MAX_SHARED_LENGTH) {
    throw new Error('This call sheet is too large to share in a URL.');
  }
  return encoded;
}

export function decodeSharedSheet(hash) {
  const match = hash.match(/^#sheet=([A-Za-z0-9_-]+)$/);
  if (!match || match[1].length > MAX_SHARED_LENGTH) return null;
  try {
    const base64 = match[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    return normalizeSheet(parsed);
  } catch {
    return null;
  }
}

export function createShareUrl(sheet) {
  const url = new URL(window.location.href);
  url.hash = `sheet=${encodeSharedSheet(sheet)}`;
  return url.toString();
}

export function readSharedSheet(hash) {
  return decodeSharedSheet(hash);
}

export function formatCallSheetText(sheet) {
  const scenes = sortScenes(sheet.scenes);
  const cast = sortCast(sheet.cast);
  const date = formatDate(sheet.shootDate) || 'Date to be confirmed';
  const lines = [
    `CALL SHEET — ${date}`,
    `Location: ${sheet.location || 'Location to be confirmed'}`,
    `General call: ${formatTime(sheet.generalCallTime) || '—'}`,
    '',
    'SCENE SCHEDULE',
    ...(scenes.length
      ? scenes.map((scene) => `Scene ${scene.number} — ${scene.description} — ${formatTime(scene.time)}`)
      : ['No scenes scheduled']),
    '',
    'CAST & TALENT',
    ...(cast.length
      ? cast.map((member) => `${member.name} — ${member.character} — ${formatTime(member.callTime)}`)
      : ['No cast listed']),
  ];
  return lines.join('\n');
}
