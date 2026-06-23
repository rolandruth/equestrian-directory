import { deduplicateListings } from '../src/dedup.js';

const base = {
  source: 'lhr',
  source_id: 'lhr-001',
  listing_name: 'Willow Creek Equestrian',
  street_address: '123 Oak Street',
  city: 'Naperville',
  state: 'IL',
  phone_number: '(630) 555-0100',
  website_url: 'https://www.willowcreek.com',
  listing_type: 'Riding School',
};

describe('deduplicateListings', () => {
  test('passes through unique records unchanged', () => {
    const result = deduplicateListings([base]);
    expect(result).toHaveLength(1);
    expect(result[0].listing_name).toBe('Willow Creek Equestrian');
  });

  test('deduplicates by website domain', () => {
    const dup = { ...base, source: 'horseops', source_id: 'ho-002', website_url: 'www.willowcreek.com' };
    const result = deduplicateListings([base, dup]);
    expect(result).toHaveLength(1);
    expect(result[0].data_source).toContain('lhr');
    expect(result[0].data_source).toContain('horseops');
  });

  test('deduplicates by phone number', () => {
    const dup = { ...base, source: 'ohorse', source_id: 'oh-003', website_url: '', phone_number: '630-555-0100' };
    const result = deduplicateListings([base, dup]);
    expect(result).toHaveLength(1);
  });

  test('deduplicates by normalized address', () => {
    const dup = { ...base, source: 'hrc', source_id: 'hrc-004', website_url: '', phone_number: '', street_address: '123 Oak St' };
    const result = deduplicateListings([base, dup]);
    expect(result).toHaveLength(1);
  });

  test('keeps distinct records', () => {
    const other = { ...base, source_id: 'lhr-005', listing_name: 'Sunset Stables', street_address: '999 Elm Road', phone_number: '(630) 999-0000', website_url: 'https://sunsetstables.com' };
    const result = deduplicateListings([base, other]);
    expect(result).toHaveLength(2);
  });

  test('merges non-empty fields from duplicate into primary', () => {
    const primary = { ...base, trainer_certifications: '' };
    const dup = { ...base, source: 'horseops', source_id: 'ho-006', trainer_certifications: 'USEF Certified', website_url: 'www.willowcreek.com' };
    const result = deduplicateListings([primary, dup]);
    expect(result[0].trainer_certifications).toBe('USEF Certified');
  });
});
