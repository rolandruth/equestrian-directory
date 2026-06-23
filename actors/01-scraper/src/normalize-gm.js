/**
 * Normalize a Google Maps Scraper record to our equestrian directory schema.
 */

const DISCIPLINE_KEYWORDS = [
  { pattern: /dressage/i, label: 'Dressage' },
  { pattern: /hunter[\s/]?jumper|hunt\s*seat|hunt\/jump|h\/j/i, label: 'Hunter/Jumper' },
  { pattern: /jumper/i, label: 'Hunter/Jumper' },
  { pattern: /hunter/i, label: 'Hunter/Jumper' },
  { pattern: /western|barrel\s*racing|reining/i, label: 'Western' },
  { pattern: /eventing/i, label: 'Eventing' },
  { pattern: /trail/i, label: 'Trail' },
];

/**
 * Take the part before the first comma (the street address segment).
 * @param {string} fullAddress
 * @returns {string}
 */
export function extractStreet(fullAddress) {
  if (!fullAddress) return '';
  return fullAddress.split(',')[0].trim();
}

/**
 * Take the second comma-delimited segment (typically the city).
 * @param {string} fullAddress
 * @returns {string}
 */
export function extractCity(fullAddress) {
  if (!fullAddress) return '';
  const parts = fullAddress.split(',');
  return parts.length >= 2 ? parts[1].trim() : '';
}

/**
 * Find a 2-letter US state code in the address string.
 * Looks for the pattern " XX " or " XX," where XX is two uppercase letters
 * that appear after a comma (i.e., in the state position).
 * @param {string} fullAddress
 * @returns {string}
 */
export function extractState(fullAddress) {
  if (!fullAddress) return '';
  // Match a 2-letter state code that appears in the address after a comma
  const match = fullAddress.match(/,\s*([A-Z]{2})\b/);
  return match ? match[1] : '';
}

/**
 * Map a Google Maps category name to our listing type.
 * @param {string} categoryName
 * @returns {string}
 */
export function inferListingType(categoryName) {
  if (!categoryName) return 'Riding School';
  const lower = categoryName.toLowerCase();
  if (lower.includes('trainer') || lower.includes('instructor')) {
    return 'Independent Trainer';
  }
  return 'Riding School';
}

/**
 * Scan title and category for known discipline keywords and return matched labels.
 * @param {string} title
 * @param {string} category
 * @returns {string[]}
 */
export function inferDisciplines(title, category) {
  const text = `${title || ''} ${category || ''}`;
  const found = new Set();
  for (const { pattern, label } of DISCIPLINE_KEYWORDS) {
    if (pattern.test(text)) {
      found.add(label);
    }
  }
  return [...found];
}

/**
 * Convert a Google Maps Scraper record to our equestrian directory schema.
 * @param {object} record - Raw record from compass/crawler-google-places
 * @param {string} sourceId - Unique identifier string for this record
 * @returns {object} Normalized record
 */
export function normalizeGoogleMapsRecord(record, sourceId) {
  return {
    source: 'google_maps',
    source_id: `gm-${sourceId}`,
    listing_name: record.title || '',
    street_address: record.street || extractStreet(record.address),
    city: record.city || extractCity(record.address),
    state: record.state || extractState(record.address),
    zip_code: record.postalCode || '',
    phone_number: record.phone || '',
    website_url: record.website || '',
    listing_type: inferListingType(record.categoryName),
    riding_discipline: inferDisciplines(record.title, record.categoryName),
    boarding_available: '',
    facility_amenities: '',
    trainer_certifications: '',
    raw_categories: record.categoryName || '',
    // Pre-populate Google data to avoid redundant Places API call in Actor 03
    manual_lat: record.location?.lat,
    manual_lng: record.location?.lng,
    google_rating: record.totalScore,
    google_review_count: record.reviewsCount,
  };
}
