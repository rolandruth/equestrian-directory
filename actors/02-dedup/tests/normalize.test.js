import {
  normalizePhone,
  normalizeDomain,
  normalizeAddress,
  normalizeState,
  normalizeDisciplines,
} from '../src/normalize.js';

describe('normalizePhone', () => {
  test('strips formatting', () => expect(normalizePhone('(630) 555-0100')).toBe('6305550100'));
  test('handles dashes', () => expect(normalizePhone('630-555-0100')).toBe('6305550100'));
  test('returns null for empty', () => expect(normalizePhone('')).toBeNull());
  test('returns null for null', () => expect(normalizePhone(null)).toBeNull());
  test('takes last 10 digits for 11-digit numbers', () => expect(normalizePhone('16305550100')).toBe('6305550100'));
});

describe('normalizeDomain', () => {
  test('strips www', () => expect(normalizeDomain('https://www.willowcreek.com')).toBe('willowcreek.com'));
  test('strips https', () => expect(normalizeDomain('https://willowcreek.com/')).toBe('willowcreek.com'));
  test('handles no protocol', () => expect(normalizeDomain('www.willowcreek.com')).toBe('willowcreek.com'));
  test('returns null for empty', () => expect(normalizeDomain('')).toBeNull());
  test('returns null for null', () => expect(normalizeDomain(null)).toBeNull());
});

describe('normalizeAddress', () => {
  test('abbreviates Street', () => expect(normalizeAddress('123 Oak Street', 'Naperville')).toBe('123 oak st|naperville'));
  test('abbreviates Road', () => expect(normalizeAddress('456 Elm Road', 'Chicago')).toBe('456 elm rd|chicago'));
  test('strips punctuation', () => expect(normalizeAddress('789 Main St.', 'Aurora')).toBe('789 main st|aurora'));
  test('returns null for empty address', () => expect(normalizeAddress('', 'Chicago')).toBeNull());
});

describe('normalizeState', () => {
  test('passes two-letter code through', () => expect(normalizeState('IL')).toBe('IL'));
  test('converts lowercase code', () => expect(normalizeState('il')).toBe('IL'));
  test('converts full name Illinois', () => expect(normalizeState('Illinois')).toBe('IL'));
  test('converts full name Indiana', () => expect(normalizeState('Indiana')).toBe('IN'));
  test('converts full name Wisconsin', () => expect(normalizeState('Wisconsin')).toBe('WI'));
});

describe('normalizeDisciplines', () => {
  test('normalizes Hunt Seat to Hunter/Jumper', () => expect(normalizeDisciplines(['Hunt Seat'])).toEqual(['Hunter/Jumper']));
  test('normalizes H/J to Hunter/Jumper', () => expect(normalizeDisciplines(['H/J'])).toEqual(['Hunter/Jumper']));
  test('deduplicates', () => expect(normalizeDisciplines(['Hunter/Jumper', 'Hunt Seat'])).toEqual(['Hunter/Jumper']));
  test('handles string input', () => expect(normalizeDisciplines('Western')).toEqual(['Western']));
  test('handles empty array', () => expect(normalizeDisciplines([])).toEqual([]));
});
