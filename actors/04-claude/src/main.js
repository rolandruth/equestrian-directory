import { Actor, Dataset } from 'apify';
import { enrichWithClaude } from './claude-client.js';

const DELAY_MS = 500;

await Actor.init();

const input = await Actor.getInput();
const { datasetId } = input;
const apiKey = process.env.ANTHROPIC_API_KEY;

if (!apiKey) throw new Error('ANTHROPIC_API_KEY environment variable is required');

const sourceDataset = await Actor.openDataset(datasetId, { forceCloud: true });
const { items: listings } = await sourceDataset.getData({ clean: true });

console.log(`Enriching ${listings.length} records with Claude AI`);

let failed = 0;
for (const listing of listings) {
  const enriched = await enrichWithClaude(listing, apiKey);
  if (enriched.enrichment_source?.includes('ai_failed')) failed++;
  await Dataset.pushData(enriched);
  await new Promise(r => setTimeout(r, DELAY_MS));
}

console.log(`Done. AI failures: ${failed}/${listings.length}`);

await Actor.exit();
