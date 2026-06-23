import { Actor, Dataset, ApifyClient } from 'apify';
import { SEARCH_QUERIES } from './queries.js';
import { normalizeGoogleMapsRecord } from './normalize-gm.js';

await Actor.init();

const input = await Actor.getInput() || {};
const queries = input.searchQueries || SEARCH_QUERIES;
const maxResultsPerQuery = input.maxResultsPerQuery || 20;

const client = new ApifyClient({ token: Actor.getEnv().token });

const allRecords = [];

for (const query of queries) {
  console.log(`Running Google Maps search: "${query}"`);

  const run = await client.actor('compass/crawler-google-places').call({
    searchStringsArray: [query],
    maxCrawledPlacesPerSearch: maxResultsPerQuery,
    language: 'en',
    countryCode: 'us',
  });

  const runDataset = await Actor.openDataset(run.defaultDatasetId, { forceCloud: true });
  const items = [];
  let dsOffset = 0;
  const DS_PAGE_SIZE = 1000;
  while (true) {
    const { items: page } = await runDataset.getData({ clean: true, offset: dsOffset, limit: DS_PAGE_SIZE });
    if (page.length === 0) break;
    items.push(...page);
    if (page.length < DS_PAGE_SIZE) break;
    dsOffset += page.length;
  }

  for (const item of items) {
    const normalized = normalizeGoogleMapsRecord(item, `${Date.now()}-${allRecords.length}`);
    // Filter to IL, IN, WI only
    if (['IL', 'IN', 'WI'].includes(normalized.state)) {
      allRecords.push(normalized);
    }
  }
}

console.log(`Total records collected: ${allRecords.length}`);
await Dataset.pushData(allRecords);
await Actor.exit();
