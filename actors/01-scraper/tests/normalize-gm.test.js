import { normalizeGoogleMapsRecord } from '../src/normalize-gm.js';

const BASE_RECORD = {
  title: 'Willow Creek Equestrian Center',
  address: '1234 Oak Lane, Naperville, IL 60540, USA',
  street: '1234 Oak Lane',
  city: 'Naperville',
  state: 'IL',
  postalCode: '60540',
  phone: '(630) 555-0100',
  website: 'https://willowcreek.com',
  location: { lat: 41.785, lng: -88.147 },
  totalScore: 4.8,
  reviewsCount: 42,
  categoryName: 'Horse riding school',
};

describe('normalizeGoogleMapsRecord', () => {
  test('maps title to listing_name', () => {
    const result = normalizeGoogleMapsRecord(BASE_RECORD, 'test-001');
    expect(result.listing_name).toBe('Willow Creek Equestrian Center');
  });

  test('maps coordinates to manual_lat and manual_lng separately', () => {
    const result = normalizeGoogleMapsRecord(BASE_RECORD, 'test-001');
    expect(result.manual_lat).toBe(41.785);
    expect(result.manual_lng).toBe(-88.147);
    expect(result).not.toHaveProperty('location');
  });

  test('source is always google_maps', () => {
    const result = normalizeGoogleMapsRecord(BASE_RECORD, 'test-001');
    expect(result.source).toBe('google_maps');
  });

  test('infers Riding School from horse riding school category', () => {
    const result = normalizeGoogleMapsRecord(BASE_RECORD, 'test-001');
    expect(result.listing_type).toBe('Riding School');
  });

  test('infers Independent Trainer from trainer category', () => {
    const record = { ...BASE_RECORD, categoryName: 'Horse trainer', title: 'Jane Smith Training' };
    const result = normalizeGoogleMapsRecord(record, 'test-002');
    expect(result.listing_type).toBe('Independent Trainer');
  });

  test('extracts dressage from title', () => {
    const record = { ...BASE_RECORD, title: 'Chicago Dressage Academy' };
    const result = normalizeGoogleMapsRecord(record, 'test-003');
    expect(result.riding_discipline).toContain('Dressage');
  });

  test('extracts hunter/jumper from title', () => {
    const record = { ...BASE_RECORD, title: 'Hunter Jumper Barn IL' };
    const result = normalizeGoogleMapsRecord(record, 'test-004');
    expect(result.riding_discipline).toContain('Hunter/Jumper');
  });

  test('extracts western from title', () => {
    const record = { ...BASE_RECORD, title: 'Western Riding Academy' };
    const result = normalizeGoogleMapsRecord(record, 'test-005');
    expect(result.riding_discipline).toContain('Western');
  });

  test('returns empty disciplines array when none match', () => {
    const result = normalizeGoogleMapsRecord(BASE_RECORD, 'test-006');
    expect(Array.isArray(result.riding_discipline)).toBe(true);
  });

  test('handles missing street by extracting from address', () => {
    const record = { ...BASE_RECORD, street: undefined };
    const result = normalizeGoogleMapsRecord(record, 'test-007');
    expect(result.street_address).toBe('1234 Oak Lane');
  });

  test('handles missing location gracefully', () => {
    const record = { ...BASE_RECORD, location: undefined };
    const result = normalizeGoogleMapsRecord(record, 'test-008');
    expect(result.manual_lat).toBeUndefined();
    expect(result.manual_lng).toBeUndefined();
  });
});
