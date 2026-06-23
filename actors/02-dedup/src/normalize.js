const STREET_ABBREVS = {
  'street': 'st', 'road': 'rd', 'avenue': 'ave', 'drive': 'dr',
  'boulevard': 'blvd', 'lane': 'ln', 'court': 'ct', 'place': 'pl',
  'circle': 'cir', 'highway': 'hwy', 'route': 'rt',
};

const STATE_NAMES = {
  'illinois': 'IL', 'indiana': 'IN', 'wisconsin': 'WI',
  'alabama': 'AL', 'alaska': 'AK', 'arizona': 'AZ', 'arkansas': 'AR',
  'california': 'CA', 'colorado': 'CO', 'connecticut': 'CT', 'delaware': 'DE',
  'florida': 'FL', 'georgia': 'GA', 'hawaii': 'HI', 'idaho': 'ID',
  'iowa': 'IA', 'kansas': 'KS', 'kentucky': 'KY', 'louisiana': 'LA',
  'maine': 'ME', 'maryland': 'MD', 'massachusetts': 'MA', 'michigan': 'MI',
  'minnesota': 'MN', 'mississippi': 'MS', 'missouri': 'MO', 'montana': 'MT',
  'nebraska': 'NE', 'nevada': 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ',
  'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC',
  'north dakota': 'ND', 'ohio': 'OH', 'oklahoma': 'OK', 'oregon': 'OR',
  'pennsylvania': 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
  'south dakota': 'SD', 'tennessee': 'TN', 'texas': 'TX', 'utah': 'UT',
  'vermont': 'VT', 'virginia': 'VA', 'washington': 'WA', 'west virginia': 'WV',
  'wyoming': 'WY',
};

const DISCIPLINE_MAP = {
  'hunt seat': 'Hunter/Jumper',
  'hunt/jump': 'Hunter/Jumper',
  'hunter jumper': 'Hunter/Jumper',
  'hunter/jumper': 'Hunter/Jumper',
  'h/j': 'Hunter/Jumper',
  'english': 'English',
  'western': 'Western',
  'dressage': 'Dressage',
  'eventing': 'Eventing',
  'trail': 'Trail',
  'barrel racing': 'Western',
  'reining': 'Western',
};

export function normalizePhone(phone) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10) return null;
  return digits.slice(-10);
}

export function normalizeDomain(url) {
  if (!url) return null;
  try {
    const withProtocol = url.startsWith('http') ? url : `https://${url}`;
    const parsed = new URL(withProtocol);
    return parsed.hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return null;
  }
}

export function normalizeAddress(address, city) {
  if (!address || !city) return null;
  let normalized = address.toLowerCase().replace(/[.,#]/g, '').trim();
  for (const [full, abbr] of Object.entries(STREET_ABBREVS)) {
    normalized = normalized.replace(new RegExp(`\\b${full}\\b`, 'g'), abbr);
  }
  return `${normalized}|${city.toLowerCase()}`;
}

export function normalizeState(state) {
  if (!state) return '';
  if (state.length === 2) return state.toUpperCase();
  return STATE_NAMES[state.toLowerCase()] || state.toUpperCase();
}

export function normalizeDisciplines(raw) {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : [raw];
  const normalized = items.map(d => DISCIPLINE_MAP[d.toLowerCase().trim()] || d);
  return [...new Set(normalized)];
}
