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

  it('round-trips Unicode call sheet data in a URL-safe token', () => {
    const sheet = {
      shootDate: '2026-12-14',
      location: 'ಬೆಂಗಳೂರು',
      generalCallTime: '07:00',
      scenes: [{ id: 'scene-1', number: '1', description: 'ಬೆಳಗಿನ ದೃಶ್ಯ 🎬', time: '08:00' }],
      cast: [{ id: 'cast-1', name: 'ಮೀರಾ शर्मा 🎥', character: 'Lead', callTime: '07:00' }],
    };
    const token = encodeSharedSheet(sheet);
    expect(decodeSharedSheet(`#sheet=${token}`)).toEqual(sheet);
    expect(decodeSharedSheet(`#sheet=${'x'.repeat(12001)}`)).toBeNull();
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
