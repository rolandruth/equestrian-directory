import { jest } from '@jest/globals';
import { enrichWithPlaces } from '../src/places-client.js';

const mockFetch = jest.fn();
global.fetch = mockFetch;

const BASE_RECORD = {
  listing_name: 'Willow Creek Equestrian',
  city: 'Naperville',
  state: 'IL',
};

describe('enrichWithPlaces', () => {
  beforeEach(() => mockFetch.mockReset());

  test('sets NOT_FOUND when search returns zero results', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ candidates: [] }),
    });

    const result = await enrichWithPlaces(BASE_RECORD, 'FAKE_KEY');
    expect(result.google_place_id).toBe('NOT_FOUND');
    expect(result.manual_lat).toBeUndefined();
  });

  test('enriches record with place details', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ candidates: [{ place_id: 'ChIJ123' }] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          result: {
            geometry: { location: { lat: 41.785, lng: -88.147 } },
            formatted_phone_number: '(630) 555-0100',
            website: 'https://willowcreek.com',
            rating: 4.8,
            user_ratings_total: 42,
            reviews: [
              { author_name: 'Jane', rating: 5, text: 'Great barn!' },
            ],
            photos: [{ photo_reference: 'ABC123' }],
          },
        }),
      });

    const result = await enrichWithPlaces(BASE_RECORD, 'FAKE_KEY');
    expect(result.google_place_id).toBe('ChIJ123');
    expect(result.manual_lat).toBe(41.785);
    expect(result.manual_lng).toBe(-88.147);
    expect(result.google_rating).toBe(4.8);
    expect(result.google_review_count).toBe(42);
    expect(result.review_1_author).toBe('Jane');
    expect(result.review_1_rating).toBe(5);
    expect(result.review_1_text).toBe('Great barn!');
    expect(result.listing_img).toContain('ABC123');
    expect(result.listing_img).toContain('FAKE_KEY');
  });

  test('truncates review text to 300 chars', async () => {
    const longText = 'x'.repeat(400);
    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ candidates: [{ place_id: 'ChIJ456' }] }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          result: {
            geometry: { location: { lat: 41.0, lng: -88.0 } },
            reviews: [{ author_name: 'Bob', rating: 4, text: longText }],
            photos: [],
          },
        }),
      });

    const result = await enrichWithPlaces(BASE_RECORD, 'FAKE_KEY');
    expect(result.review_1_text.length).toBeLessThanOrEqual(300);
  });
});
