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

console.log(`Enriching ${listings.length} records with Google Places`);

let notFound = 0;
for (const listing of listings) {
  const enriched = await enrichWithPlaces(listing, apiKey);
  if (enriched.google_place_id === 'NOT_FOUND') notFound++;
  await Dataset.pushData(enriched);
  await new Promise(r => setTimeout(r, DELAY_MS));
}

console.log(`Done. NOT_FOUND: ${notFound}/${listings.length}`);

await Actor.exit();
