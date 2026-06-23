import { mapRecordToRow } from '../src/csv-export.js';

const FIELD_MAP = {
  listing_name: 'geodir_field_1',
  listing_type: 'geodir_field_2',
  street_address: 'geodir_field_3',
  manual_lat: 'geodir_field_4',
  manual_lng: 'geodir_field_5',
  riding_discipline: 'geodir_field_6',
};

const RECORD = {
  listing_name: 'Willow Creek Equestrian',
  listing_type: 'Riding School',
  street_address: '123 Oak St',
  manual_lat: 41.785,
  manual_lng: -88.147,
  city: 'Naperville',
  state: 'IL',
  riding_discipline: ['Hunter/Jumper', 'Dressage'],
  post_status: 'publish',
  gate_fail_reason: null,
};

describe('mapRecordToRow', () => {
  test('maps schema fields to GeoDirectory keys', () => {
    const row = mapRecordToRow(RECORD, FIELD_MAP, '2026-06-23');
    expect(row['geodir_field_1']).toBe('Willow Creek Equestrian');
    expect(row['geodir_field_3']).toBe('123 Oak St');
    expect(row['geodir_field_4']).toBe(41.785);
  });

  test('joins array fields with comma', () => {
    const row = mapRecordToRow(RECORD, FIELD_MAP, '2026-06-23');
    expect(row['geodir_field_6']).toBe('Hunter/Jumper,Dressage');
  });

  test('always sets fixed import control fields', () => {
    const row = mapRecordToRow(RECORD, FIELD_MAP, '2026-06-23');
    expect(row['post_status']).toBe('publish');
    expect(row['featured']).toBe(0);
    expect(row['date']).toBe('2026-06-23');
  });

  test('always sets monetization fields to empty/basic', () => {
    const row = mapRecordToRow(RECORD, FIELD_MAP, '2026-06-23');
    expect(row['listing_tier']).toBe('basic');
    expect(row['advertiser_cta_url']).toBe('');
    expect(row['affiliate_hook_category']).toBe('');
    expect(row['email_optin_hook']).toBe('');
  });

  test('does not include gate_fail_reason in output', () => {
    const failedRecord = { ...RECORD, post_status: 'draft', gate_fail_reason: 'missing_photo' };
    const row = mapRecordToRow(failedRecord, FIELD_MAP, '2026-06-23');
    expect(row['gate_fail_reason']).toBeUndefined();
  });

  test('sanitizes formula-character values to prevent CSV injection', () => {
    const maliciousRecord = { ...RECORD, listing_name: '=SUM(A1)', listing_type: '+cmd|test' };
    const row = mapRecordToRow(maliciousRecord, FIELD_MAP, '2026-06-23');
    expect(row['geodir_field_1']).toBe("'=SUM(A1)");
    expect(row['geodir_field_2']).toBe("'+cmd|test");
  });
});
