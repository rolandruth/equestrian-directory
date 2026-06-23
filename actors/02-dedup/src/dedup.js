import { normalizePhone, normalizeDomain, normalizeAddress } from './normalize.js';

export function deduplicateListings(listings) {
  const byDomain = new Map();
  const byPhone = new Map();
  const byAddress = new Map();
  const deduped = [];

  for (const listing of listings) {
    const domain = normalizeDomain(listing.website_url);
    const phone = normalizePhone(listing.phone_number);
    const address = normalizeAddress(listing.street_address, listing.city);

    let existingIdx = null;

    if (domain && byDomain.has(domain)) existingIdx = byDomain.get(domain);
    else if (phone && byPhone.has(phone)) existingIdx = byPhone.get(phone);
    else if (address && byAddress.has(address)) existingIdx = byAddress.get(address);

    if (existingIdx !== null) {
      deduped[existingIdx] = mergeListings(deduped[existingIdx], listing);
      // Update index with incoming record's keys so future records can match via any key
      if (domain && !byDomain.has(domain)) byDomain.set(domain, existingIdx);
      if (phone && !byPhone.has(phone)) byPhone.set(phone, existingIdx);
      if (address && !byAddress.has(address)) byAddress.set(address, existingIdx);
    } else {
      const idx = deduped.length;
      deduped.push({ ...listing, data_source: listing.source });
      if (domain) byDomain.set(domain, idx);
      if (phone) byPhone.set(phone, idx);
      if (address) byAddress.set(address, idx);
    }
  }

  return deduped;
}

function mergeListings(primary, incoming) {
  const merged = { ...primary };

  const sources = new Set([
    ...(primary.data_source || '').split('|').filter(Boolean),
    incoming.source,
  ]);
  merged.data_source = [...sources].join('|');

  for (const [key, value] of Object.entries(incoming)) {
    if (key === 'data_source' || key === 'source') continue;
    if (Array.isArray(value) && Array.isArray(merged[key])) {
      merged[key] = [...new Set([...merged[key], ...value])];
    } else if (!merged[key] && value) {
      merged[key] = value;
    }
  }

  return merged;
}
