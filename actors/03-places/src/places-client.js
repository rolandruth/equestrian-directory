const PLACES_BASE = 'https://maps.googleapis.com/maps/api/place';
const PHOTO_BASE = 'https://maps.googleapis.com/maps/api/place/photo';

async function searchPlace(name, city, state, apiKey) {
  const query = encodeURIComponent(`${name} ${city} ${state}`);
  const fields = 'place_id';
  const url = `${PLACES_BASE}/findplacefromtext/json?input=${query}&inputtype=textquery&fields=${fields}&key=${apiKey}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Places search HTTP ${res.status}`);
  const data = await res.json();
  if (data.status && !['OK', 'ZERO_RESULTS'].includes(data.status)) {
    throw new Error(`Places search status: ${data.status}`);
  }
  return data.candidates?.[0]?.place_id || null;
}

async function getPlaceDetails(placeId, apiKey) {
  const fields = [
    'geometry', 'formatted_phone_number', 'website',
    'rating', 'user_ratings_total', 'reviews', 'photos',
  ].join(',');
  const url = `${PLACES_BASE}/details/json?place_id=${placeId}&fields=${fields}&key=${apiKey}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Places details HTTP ${res.status}`);
  const data = await res.json();
  if (data.status && !['OK'].includes(data.status)) {
    throw new Error(`Places details status: ${data.status}`);
  }
  return data.result || null;
}

function buildPhotoUrl(photoReference, apiKey) {
  const params = new URLSearchParams({
    maxwidth: '1200',
    photo_reference: photoReference,
    key: apiKey,
  });
  return `${PHOTO_BASE}?${params.toString()}`;
}

export async function enrichWithPlaces(record, apiKey) {
  const placeId = await searchPlace(record.listing_name, record.city, record.state, apiKey);

  if (!placeId) {
    return { ...record, google_place_id: 'NOT_FOUND' };
  }

  const details = await getPlaceDetails(placeId, apiKey);
  if (!details) {
    return { ...record, google_place_id: placeId };
  }

  const reviews = details.reviews || [];
  const firstPhoto = details.photos?.[0]?.photo_reference;

  return {
    ...record,
    google_place_id: placeId,
    // Preserve pre-existing coordinates (from Actor 01) if Places API returns null geometry
    manual_lat: details.geometry?.location?.lat ?? record.manual_lat,
    manual_lng: details.geometry?.location?.lng ?? record.manual_lng,
    phone_number: record.phone_number || details.formatted_phone_number || '',
    website_url: record.website_url || details.website || '',
    google_rating: details.rating ?? record.google_rating,
    google_review_count: details.user_ratings_total ?? record.google_review_count,
    review_1_author: reviews[0]?.author_name || '',
    review_1_rating: reviews[0]?.rating || '',
    review_1_text: (reviews[0]?.text || '').slice(0, 300),
    review_2_author: reviews[1]?.author_name || '',
    review_2_rating: reviews[1]?.rating || '',
    review_2_text: (reviews[1]?.text || '').slice(0, 300),
    review_3_author: reviews[2]?.author_name || '',
    review_3_rating: reviews[2]?.rating || '',
    review_3_text: (reviews[2]?.text || '').slice(0, 300),
    listing_img: firstPhoto ? buildPhotoUrl(firstPhoto, apiKey) : '',
  };
}
