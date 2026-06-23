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
      json: async () => ({ status: 'ZERO_RESULTS', candidates: [] }),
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

  test('throws on HTTP error from Places search', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 429 });
    await expect(enrichWithPlaces(BASE_RECORD, 'FAKE_KEY')).rejects.toThrow('HTTP 429');
  });

  test('throws on OVER_QUERY_LIMIT status from Places search', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'OVER_QUERY_LIMIT' }),
    });
    await expect(enrichWithPlaces(BASE_RECORD, 'FAKE_KEY')).rejects.toThrow('OVER_QUERY_LIMIT');
  });

  test('preserves pre-existing coordinates when Places API returns no geometry', async () => {
    const recordWithCoords = { ...BASE_RECORD, manual_lat: 41.0, manual_lng: -88.5 };
    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'OK', candidates: [{ place_id: 'ChIJXYZ' }] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ result: { rating: 4.5, user_ratings_total: 10 } }) });
    const result = await enrichWithPlaces(recordWithCoords, 'FAKE_KEY');
    expect(result.manual_lat).toBe(41.0);
    expect(result.manual_lng).toBe(-88.5);
  });

  test('preserves pre-existing google_rating when Places API returns no rating', async () => {
    const recordWithRating = { ...BASE_RECORD, google_rating: 4.2, google_review_count: 55 };
    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ status: 'OK', candidates: [{ place_id: 'ChIJABC' }] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ result: { geometry: { location: { lat: 41.0, lng: -88.0 } } } }) });
    const result = await enrichWithPlaces(recordWithRating, 'FAKE_KEY');
    expect(result.google_rating).toBe(4.2);
    expect(result.google_review_count).toBe(55);
  });
});
