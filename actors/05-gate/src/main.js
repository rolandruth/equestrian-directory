import { Actor, Dataset } from 'apify';
import { stringify } from 'csv-stringify/sync';
import { runGate } from './gate.js';
import { mapRecordToRow } from './csv-export.js';

await Actor.init();

const input = await Actor.getInput();
const { datasetId, fieldMap } = input;

if (!fieldMap) {
  throw new Error('fieldMap must be provided in actor input as a JSON object');
}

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

console.log(`Running anti-thin gate on ${listings.length} records`);

function isSafePhotoUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname.endsWith('googleapis.com');
  } catch { return false; }
}

async function photoUrlValid(url) {
  if (!isSafePhotoUrl(url)) return false;
  try {
    const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(5000) });
    return res.ok;
  } catch { return false; }
}

const runDate = new Date().toISOString().split('T')[0];
let passed = 0;
let failed = 0;
const rows = [];

for (const listing of listings) {
  const photoOk = await photoUrlValid(listing.listing_img);
  const record = photoOk ? listing : { ...listing, listing_img: '' };
  const gateResult = runGate(record);
  const enrichedRecord = { ...record, ...gateResult };

  if (gateResult.passes) passed++; else failed++;
  rows.push(mapRecordToRow(enrichedRecord, fieldMap, runDate));
}

console.log(`Gate results: ${passed} publish, ${failed} draft`);

const csv = stringify(rows, { header: true });
const store = await Actor.openKeyValueStore();
await store.setValue('final_import.csv', csv, { contentType: 'text/csv' });

console.log('CSV saved to key-value store as final_import.csv');

await Actor.exit();
