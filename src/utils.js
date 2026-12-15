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
const MAX_SHARED_BYTES = Math.floor(MAX_SHARED_LENGTH * 3 / 4);

function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(encoded) {
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

function base64Url(bytes) {
  return bytesToBase64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function readStreamBytes(stream, maxLength) {
  const reader = stream.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > maxLength) {
        await reader.cancel();
        throw new Error('This call sheet is too large to share in a URL.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

async function transformBytes(bytes, StreamType, maxLength) {
  const stream = new Blob([bytes]).stream().pipeThrough(new StreamType('deflate-raw'));
  return readStreamBytes(stream, maxLength);
}

function compactSheet(sheet) {
  const normalized = normalizeSheet(sheet);
  if (!normalized) throw new Error('Could not create a share link for this call sheet.');
  return [
    1,
    normalized.shootDate,
    normalized.location,
    normalized.generalCallTime,
    normalized.scenes.map(({ number, description, time }) => [number, description, time]),
    normalized.cast.map(({ name, character, callTime }) => [name, character, callTime]),
  ];
}

function unpackCompactSheet(value) {
  if (
    !Array.isArray(value)
    || value.length !== 6
    || value[0] !== 1
    || !value.slice(1, 4).every((field) => typeof field === 'string')
    || !Array.isArray(value[4])
    || !Array.isArray(value[5])
  ) return null;

  const scenes = value[4].map((row) => (
    Array.isArray(row) && row.length === 3 && row.every((field) => typeof field === 'string')
      ? { number: row[0], description: row[1], time: row[2] }
      : null
  ));
  const cast = value[5].map((row) => (
    Array.isArray(row) && row.length === 3 && row.every((field) => typeof field === 'string')
      ? { name: row[0], character: row[1], callTime: row[2] }
      : null
  ));
  if (scenes.includes(null) || cast.includes(null)) return null;

  return normalizeSheet({
    shootDate: value[1],
    location: value[2],
    generalCallTime: value[3],
    scenes,
    cast,
  });
}

export async function encodeSharedSheet(sheet) {
  const json = new TextEncoder().encode(JSON.stringify(compactSheet(sheet)));
  if (json.length > MAX_SHARED_BYTES) {
    throw new Error('This call sheet is too large to share in a URL.');
  }

  let mode = 0;
  let payload = json;
  if (typeof CompressionStream === 'function' && typeof DecompressionStream === 'function') {
    try {
      const compressed = await transformBytes(json, CompressionStream, MAX_SHARED_BYTES - 1);
      if (compressed.length < json.length) {
        mode = 1;
        payload = compressed;
      }
    } catch {
      // Unsupported compression formats fall back to the compact JSON bytes.
    }
  }

  const framed = new Uint8Array(payload.length + 1);
  framed[0] = mode;
  framed.set(payload, 1);
  const encoded = base64Url(framed);
  if (encoded.length > MAX_SHARED_LENGTH) {
    throw new Error('This call sheet is too large to share in a URL.');
  }
  return encoded;
}

async function decodeLegacySharedSheet(encoded) {
  const bytes = base64ToBytes(encoded);
  const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  return normalizeSheet(parsed);
}

async function decodeCompactSharedSheet(encoded) {
  const framed = base64ToBytes(encoded);
  if (framed.length < 2) return null;
  const mode = framed[0];
  let bytes = framed.subarray(1);
  if (mode === 1) {
    if (typeof DecompressionStream !== 'function') return null;
    bytes = await transformBytes(bytes, DecompressionStream, MAX_SHARED_BYTES);
  } else if (mode !== 0) {
    return null;
  }
  const parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  return unpackCompactSheet(parsed);
}

export async function decodeSharedSheet(hash) {
  if (typeof hash !== 'string') return null;
  const legacyMatch = hash.match(/^#sheet=([A-Za-z0-9_-]+)$/);
  const compactMatch = hash.match(/^#s=([A-Za-z0-9_-]+)$/);
  const match = compactMatch || legacyMatch;
  if (!match || match[1].length > MAX_SHARED_LENGTH) return null;
  try {
    return compactMatch
      ? await decodeCompactSharedSheet(compactMatch[1])
      : await decodeLegacySharedSheet(legacyMatch[1]);
  } catch {
    return null;
  }
}

export async function createShareUrl(sheet) {
  const url = new URL(window.location.href);
  url.hash = `s=${await encodeSharedSheet(sheet)}`;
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
