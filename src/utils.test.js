import { describe, expect, it } from 'vitest';
import {
  decodeSharedSheet,
  encodeSharedSheet,
  formatCallSheetText,
  sortCast,
  sortScenes,
  validateCast,
  validateScene,
} from './utils.js';

const sharedSample = {
  shootDate: '2026-12-15',
  location: 'ಬೆಂಗಳೂರು Film City',
  generalCallTime: '07:00',
  scenes: [
    { id: 'scene-old-1', number: '12A', description: 'ಬೆಳಗಿನ ದೃಶ್ಯ 🎬 — opening shot', time: '08:00' },
    { id: 'scene-old-2', number: '14', description: 'Interior conversation — take two', time: '10:30' },
  ],
  cast: [
    { id: 'cast-old-1', name: 'ಮೀರಾ शर्मा 🎥', character: 'Lead', callTime: '07:00' },
    { id: 'cast-old-2', name: 'Arjun', character: 'Friend', callTime: '07:30' },
  ],
};

function encodeLegacyToken(sheet) {
  const bytes = new TextEncoder().encode(JSON.stringify(sheet));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function withoutIds(sheet) {
  return {
    ...sheet,
    scenes: sheet.scenes.map(({ id, ...scene }) => scene),
    cast: sheet.cast.map(({ id, ...member }) => member),
  };
}

describe('call sheet utilities', () => {
  it('sorts scenes and cast by time, then scene number or name for ties', () => {
    expect(sortScenes([
      { number: '12', time: '08:00' },
      { number: '2', time: '08:00' },
      { number: '1', time: '07:30' },
    ]).map(({ number }) => number)).toEqual(['1', '2', '12']);
    expect(sortScenes([
      { number: '2', description: 'First entered', time: '08:00' },
      { number: '2', description: 'Second entered', time: '08:00' },
    ]).map(({ description }) => description)).toEqual(['First entered', 'Second entered']);

    expect(sortCast([
      { name: 'Zoe', callTime: '07:00' },
      { name: 'Asha', callTime: '07:00' },
      { name: 'Mina', callTime: '08:00' },
    ]).map(({ name }) => name)).toEqual(['Asha', 'Zoe', 'Mina']);
    expect(sortCast([
      { name: 'Asha', callTime: '07:00', character: 'First' },
      { name: 'Asha', callTime: '07:00', character: 'Second' },
    ]).map(({ character }) => character)).toEqual(['First', 'Second']);
  });

  it('requires a scene time and cast call time along with their other fields', () => {
    expect(validateScene({ number: '1', description: 'Wide shot', time: '' })).toMatch(/shooting time/i);
    expect(validateScene({ number: '1', description: 'Wide shot', time: '09:00' })).toBe('');
    expect(validateCast({ name: 'ಮೀರಾ', character: 'Lead', callTime: '' })).toMatch(/call time/i);
    expect(validateCast({ name: 'ಮೀರಾ', character: 'Lead', callTime: '09:00' })).toBe('');
  });

  it('round-trips compact Unicode links and regenerates item ids', async () => {
    const token = await encodeSharedSheet(sharedSample);
    const decoded = await decodeSharedSheet(`#s=${token}`);
    expect(withoutIds(decoded)).toEqual(withoutIds(sharedSample));
    expect(decoded.scenes[0].id).not.toBe('scene-old-1');
    expect(decoded.cast[0].id).not.toBe('cast-old-1');
  });

  it('continues to decode old #sheet links', async () => {
    const oldToken = encodeLegacyToken(sharedSample);
    expect(await decodeSharedSheet(`#sheet=${oldToken}`)).toEqual(sharedSample);
  });

  it('returns null for corrupt or excessively long share links', async () => {
    expect(await decodeSharedSheet('#s=%%%')).toBeNull();
    expect(await decodeSharedSheet('#sheet=not-json')).toBeNull();
    expect(await decodeSharedSheet(`#s=${'x'.repeat(12001)}`)).toBeNull();
  });

  it('makes a sample share link less than 60% of the old link length', async () => {
    const newLink = `https://calltime.example/#s=${await encodeSharedSheet(sharedSample)}`;
    const oldLink = `https://calltime.example/#sheet=${encodeLegacyToken(sharedSample)}`;
    expect(newLink.length).toBeLessThan(oldLink.length * 0.6);
  });

  it('formats a plain-text sheet with scenes and cast in time order', () => {
    const text = formatCallSheetText({
      shootDate: '2026-12-14',
      location: 'ಬೆಂಗಳೂರು',
      generalCallTime: '07:00',
      scenes: [
        { number: '2', description: 'Late scene', time: '10:00' },
        { number: '1', description: 'Early scene', time: '08:00' },
      ],
      cast: [
        { name: 'Zoe', character: 'Friend', callTime: '09:00' },
        { name: 'ಮೀರಾ', character: 'Lead', callTime: '07:00' },
      ],
    });
    expect(text.indexOf('Scene 1')).toBeLessThan(text.indexOf('Scene 2'));
    expect(text.indexOf('ಮೀರಾ')).toBeLessThan(text.indexOf('Zoe'));
    expect(text).toContain('Location: ಬೆಂಗಳೂರು');
    expect(text).toContain('General call: 7:00 AM');
  });
});
