import { Actor, Dataset } from 'apify';
import { deduplicateListings } from './dedup.js';
import { normalizeState, normalizeDisciplines } from './normalize.js';

await Actor.init();

const input = await Actor.getInput();
const { datasetId } = input;

const sourceDataset = await Actor.openDataset(datasetId, { forceCloud: true });
const { items: rawListings } = await sourceDataset.getData({ clean: true });

console.log(`Loaded ${rawListings.length} raw listings from dataset ${datasetId}`);

// Normalize state and disciplines before dedup
const normalized = rawListings.map(l => ({
  ...l,
  state: normalizeState(l.state),
  riding_discipline: normalizeDisciplines(l.riding_discipline),
}));

const deduped = deduplicateListings(normalized);
console.log(`Deduped: ${rawListings.length} → ${deduped.length} records`);

await Dataset.pushData(deduped);

await Actor.exit();
