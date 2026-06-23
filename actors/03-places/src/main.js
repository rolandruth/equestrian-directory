import { Actor, Dataset } from 'apify';
import { enrichWithPlaces } from './places-client.js';

const DELAY_MS = 100; // 10 req/sec max

await Actor.init();

const input = await Actor.getInput();
const { datasetId } = input;
const apiKey = process.env.GOOGLE_PLACES_API_KEY;

if (!apiKey) throw new Error('GOOGLE_PLACES_API_KEY environment variable is required');

const sourceDataset = await Actor.openDataset(datasetId, { forceCloud: true });
const listings = [];
let offset = 0;
const PAGE_SIZE = 1000;
while (true) {
  const { items } = await sourceDataset.getData({ clean: true, offset, limit: PAGE_SIZE });
  if (items.length === 0) break;
  listings.push(...items);
  if (items.length < PAGE_SIZE) break;
  offset += items.length;
}

const maxRecords = input.maxRecords || 5000;
if (listings.length > maxRecords) {
  throw new Error(`Dataset has ${listings.length} records, exceeding maxRecords cap of ${maxRecords}. Set input.maxRecords to override.`);
}

console.log(`Enriching ${listings.length} records with Google Places`);

let notFound = 0;
for (const listing of listings) {
  let enriched;
  try {
    enriched = await enrichWithPlaces(listing, apiKey);
  } catch (err) {
    console.warn(`Places enrichment failed for "${listing.listing_name}": ${err.message}`);
    enriched = { ...listing, google_place_id: 'ERROR' };
  }
  if (enriched.google_place_id === 'NOT_FOUND' || enriched.google_place_id === 'ERROR') notFound++;
  await Dataset.pushData(enriched);
  await new Promise(r => setTimeout(r, DELAY_MS));
}

console.log(`Done. NOT_FOUND: ${notFound}/${listings.length}`);

await Actor.exit();
