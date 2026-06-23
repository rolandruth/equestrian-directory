import { runGate } from '../src/gate.js';

const PASSING_RECORD = {
  listing_name: 'Willow Creek Equestrian',
  street_address: '123 Oak St',
  city: 'Naperville',
  state: 'IL',
  manual_lat: 41.785,
  manual_lng: -88.147,
  listing_img: 'https://maps.googleapis.com/maps/api/place/photo?ref=ABC',
  listing_content: '<p>' + 'x'.repeat(200) + '</p>',
  listing_type: 'Riding School',
  ...Object.fromEntries(
    Array.from({ length: 20 }, (_, i) => [`qa_${i+1}_answer`, 'y'.repeat(50)])
  ),
};

describe('runGate', () => {
  test('passes a complete valid record', () => {
    const result = runGate(PASSING_RECORD);
    expect(result.passes).toBe(true);
    expect(result.post_status).toBe('publish');
    expect(result.gate_fail_reason).toBeNull();
  });

  test('fails when listing_name is missing', () => {
    const result = runGate({ ...PASSING_RECORD, listing_name: '' });
    expect(result.passes).toBe(false);
    expect(result.gate_fail_reason).toContain('missing_listing_name');
  });

  test('fails when coordinates are missing', () => {
    const result = runGate({ ...PASSING_RECORD, manual_lat: null, manual_lng: null });
    expect(result.passes).toBe(false);
    expect(result.gate_fail_reason).toContain('missing_coordinates');
  });

  test('fails when listing_img is empty', () => {
    const result = runGate({ ...PASSING_RECORD, listing_img: '' });
    expect(result.passes).toBe(false);
    expect(result.gate_fail_reason).toContain('missing_photo');
  });

  test('fails when listing_content is under 200 chars', () => {
    const result = runGate({ ...PASSING_RECORD, listing_content: '<p>Too short</p>' });
    expect(result.passes).toBe(false);
    expect(result.gate_fail_reason).toContain('thin_content');
  });

  test('fails when listing_type is not a valid value', () => {
    const result = runGate({ ...PASSING_RECORD, listing_type: 'Boarding Barn' });
    expect(result.passes).toBe(false);
    expect(result.gate_fail_reason).toContain('invalid_listing_type');
  });

  test('fails when a Q&A answer is under 50 chars', () => {
    const result = runGate({ ...PASSING_RECORD, qa_3_answer: 'Too short' });
    expect(result.passes).toBe(false);
    expect(result.gate_fail_reason).toContain('thin_qa_answer_3');
  });

  test('reports multiple failures', () => {
    const result = runGate({ ...PASSING_RECORD, listing_name: '', listing_img: '' });
    expect(result.gate_fail_reason).toContain('missing_listing_name');
    expect(result.gate_fail_reason).toContain('missing_photo');
  });

  test('fails when qa_15_answer is missing', () => {
    const result = runGate({ ...PASSING_RECORD, qa_15_answer: '' });
    expect(result.passes).toBe(false);
    expect(result.gate_fail_reason).toContain('thin_qa_answer_15');
  });
});
