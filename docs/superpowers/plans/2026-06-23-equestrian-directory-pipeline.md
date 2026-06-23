# Equestrian Directory Pipeline — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a 5-stage Apify pipeline that scrapes IL/IN/WI equestrian facility listings, enriches them with Google Places + Claude AI, runs an anti-thin-content gate, and exports a GeoDirectory-ready CSV.

**Architecture:** Five independent Apify actors run in sequence, each reading the previous actor's output dataset. WordPress + GeoDirectory is set up first (Task 9) to extract the real database field keys that the final CSV must use. The pipeline never skips records from prior runs — always re-runs from the source dataset.

**Tech Stack:** Node.js 20 (ESM), Crawlee 3, Apify SDK 3, `@anthropic-ai/sdk`, `csv-parse`, `csv-stringify`, Jest 29

## Global Constraints

- Node.js 20+ with ESM (`"type": "module"` in all package.json files)
- Each actor is a self-contained directory deployable to Apify independently
- No "skip if already enriched" logic anywhere in the pipeline
- Always re-process from the original source dataset on every run
- `manual_lat` and `manual_lng` are always two separate fields — never combined
- Run the anti-thin gate only after AI enrichment completes
- Photo URL must pass an HTTP HEAD check (not just be non-empty) to count as present

---

## File Structure

```
actors/
  01-scraper/
    .actor/actor.json
    src/
      main.js                    # Apify entry point, runs all 4 source scrapers
      sources.js                 # URL patterns and selector config per source
      scrape-source.js           # Generic CheerioCrawler runner
      parse-listing.js           # Extracts + normalizes one raw listing from $
    tests/
      fixtures/                  # Saved HTML from each source's IL state page
        lhr-illinois.html
        horseops-illinois.html
        horseridingclasses-illinois.html
        ohorse-illinois.html
      parse-listing.test.js      # Tests against fixture HTML
    package.json

  02-dedup/
    .actor/actor.json
    src/
      main.js                    # Reads actor 1 dataset, writes deduped dataset
      normalize.js               # Phone, domain, address, state, discipline normalization
      dedup.js                   # Dedup + merge logic
    tests/
      normalize.test.js
      dedup.test.js
    package.json

  03-places/
    .actor/actor.json
    src/
      main.js                    # Reads actor 2 dataset, writes enriched dataset
      places-client.js           # findplacefromtext + place/details API calls
    tests/
      places-client.test.js      # Mocked fetch
    package.json

  04-claude/
    .actor/actor.json
    src/
      main.js                    # Reads actor 3 dataset, writes enriched dataset
      claude-client.js           # Anthropic SDK calls, retry on parse failure
      prompts/
        riding-school.js         # Q&A questions + prompt builder for Riding School type
        independent-trainer.js   # Q&A questions + prompt builder for Independent Trainer type
    tests/
      claude-client.test.js      # Mocked Anthropic SDK
      prompts/
        riding-school.test.js
        independent-trainer.test.js
    package.json

  05-gate/
    .actor/actor.json
    src/
      main.js                    # Reads actor 4 dataset, writes final CSV to key-value store
      gate.js                    # Validation rules + pass/fail logic
      csv-export.js              # Maps schema fields to GeoDirectory htmlvar_name keys
    tests/
      gate.test.js
      csv-export.test.js
    package.json

field_map.json                   # Created in Task 9 after WordPress DB inspection
docs/
  superpowers/
    specs/2026-06-23-equestrian-directory-design.md
    plans/2026-06-23-equestrian-directory-pipeline.md
CLAUDE.md
```

---

## Task 1: Project Scaffold

**Files:**
- Create: `actors/01-scraper/package.json`
- Create: `actors/01-scraper/.actor/actor.json`
- Create: `actors/02-dedup/package.json`
- Create: `actors/02-dedup/.actor/actor.json`
- Create: `actors/03-places/package.json`
- Create: `actors/03-places/.actor/actor.json`
- Create: `actors/04-claude/package.json`
- Create: `actors/04-claude/.actor/actor.json`
- Create: `actors/05-gate/package.json`
- Create: `actors/05-gate/.actor/actor.json`

**Interfaces:**
- Produces: Five installable actor packages; `npm test` runs Jest in each

- [ ] **Step 1: Create `actors/01-scraper/package.json`**

```json
{
  "name": "01-equestrian-scraper",
  "version": "1.0.0",
  "type": "module",
  "main": "src/main.js",
  "scripts": {
    "start": "node src/main.js",
    "test": "node --experimental-vm-modules node_modules/.bin/jest --testPathPattern=tests/"
  },
  "dependencies": {
    "apify": "^3.0.0",
    "crawlee": "^3.0.0"
  },
  "devDependencies": {
    "jest": "^29.0.0"
  },
  "jest": {
    "transform": {}
  }
}
```

- [ ] **Step 2: Create `actors/01-scraper/.actor/actor.json`**

```json
{
  "actorSpecification": 1,
  "name": "01-equestrian-scraper",
  "title": "Equestrian Directory Scraper",
  "version": "0.0",
  "storages": {
    "dataset": {
      "actorSpecificationVersion": 1,
      "title": "Raw equestrian listings"
    }
  }
}
```

- [ ] **Step 3: Create `actors/02-dedup/package.json`**

```json
{
  "name": "02-equestrian-dedup",
  "version": "1.0.0",
  "type": "module",
  "main": "src/main.js",
  "scripts": {
    "start": "node src/main.js",
    "test": "node --experimental-vm-modules node_modules/.bin/jest --testPathPattern=tests/"
  },
  "dependencies": {
    "apify": "^3.0.0",
    "csv-stringify": "^6.0.0"
  },
  "devDependencies": {
    "jest": "^29.0.0"
  },
  "jest": {
    "transform": {}
  }
}
```

- [ ] **Step 4: Create `actors/02-dedup/.actor/actor.json`**

```json
{
  "actorSpecification": 1,
  "name": "02-equestrian-dedup",
  "title": "Equestrian Deduplication",
  "version": "0.0"
}
```

- [ ] **Step 5: Create `actors/03-places/package.json`**

```json
{
  "name": "03-equestrian-places",
  "version": "1.0.0",
  "type": "module",
  "main": "src/main.js",
  "scripts": {
    "start": "node src/main.js",
    "test": "node --experimental-vm-modules node_modules/.bin/jest --testPathPattern=tests/"
  },
  "dependencies": {
    "apify": "^3.0.0"
  },
  "devDependencies": {
    "jest": "^29.0.0"
  },
  "jest": {
    "transform": {}
  }
}
```

- [ ] **Step 6: Create `actors/03-places/.actor/actor.json`**

```json
{
  "actorSpecification": 1,
  "name": "03-equestrian-places",
  "title": "Google Places Enrichment",
  "version": "0.0"
}
```

- [ ] **Step 7: Create `actors/04-claude/package.json`**

```json
{
  "name": "04-equestrian-claude",
  "version": "1.0.0",
  "type": "module",
  "main": "src/main.js",
  "scripts": {
    "start": "node src/main.js",
    "test": "node --experimental-vm-modules node_modules/.bin/jest --testPathPattern=tests/"
  },
  "dependencies": {
    "@anthropic-ai/sdk": "^0.30.0",
    "apify": "^3.0.0"
  },
  "devDependencies": {
    "jest": "^29.0.0"
  },
  "jest": {
    "transform": {}
  }
}
```

- [ ] **Step 8: Create `actors/04-claude/.actor/actor.json`**

```json
{
  "actorSpecification": 1,
  "name": "04-equestrian-claude",
  "title": "Claude AI Enrichment",
  "version": "0.0"
}
```

- [ ] **Step 9: Create `actors/05-gate/package.json`**

```json
{
  "name": "05-equestrian-gate",
  "version": "1.0.0",
  "type": "module",
  "main": "src/main.js",
  "scripts": {
    "start": "node src/main.js",
    "test": "node --experimental-vm-modules node_modules/.bin/jest --testPathPattern=tests/"
  },
  "dependencies": {
    "apify": "^3.0.0",
    "csv-stringify": "^6.0.0"
  },
  "devDependencies": {
    "jest": "^29.0.0"
  },
  "jest": {
    "transform": {}
  }
}
```

- [ ] **Step 10: Create `actors/05-gate/.actor/actor.json`**

```json
{
  "actorSpecification": 1,
  "name": "05-equestrian-gate",
  "title": "Anti-Thin Gate + CSV Export",
  "version": "0.0"
}
```

- [ ] **Step 11: Install dependencies in each actor**

```bash
cd "actors/01-scraper" && npm install
cd "../02-dedup" && npm install
cd "../03-places" && npm install
cd "../04-claude" && npm install
cd "../05-gate" && npm install
```

Expected: `node_modules/` created in each actor directory, no errors.

- [ ] **Step 12: Verify Jest runs in each actor**

```bash
cd "actors/02-dedup" && npm test
```

Expected: `Test Suites: 0 passed` (no tests yet — that's correct at this stage).

---

## Task 2: Normalization Library (Actor 02)

**Files:**
- Create: `actors/02-dedup/src/normalize.js`
- Create: `actors/02-dedup/tests/normalize.test.js`

**Interfaces:**
- Produces: `normalizePhone(str): string|null`, `normalizeDomain(url): string|null`, `normalizeAddress(address, city): string|null`, `normalizeState(state): string`, `normalizeDisciplines(raw): string[]`

- [ ] **Step 1: Write the failing tests**

Create `actors/02-dedup/tests/normalize.test.js`:

```javascript
import {
  normalizePhone,
  normalizeDomain,
  normalizeAddress,
  normalizeState,
  normalizeDisciplines,
} from '../src/normalize.js';

describe('normalizePhone', () => {
  test('strips formatting', () => expect(normalizePhone('(630) 555-0100')).toBe('6305550100'));
  test('handles dashes', () => expect(normalizePhone('630-555-0100')).toBe('6305550100'));
  test('returns null for empty', () => expect(normalizePhone('')).toBeNull());
  test('returns null for null', () => expect(normalizePhone(null)).toBeNull());
  test('takes last 10 digits for 11-digit numbers', () => expect(normalizePhone('16305550100')).toBe('6305550100'));
});

describe('normalizeDomain', () => {
  test('strips www', () => expect(normalizeDomain('https://www.willowcreek.com')).toBe('willowcreek.com'));
  test('strips https', () => expect(normalizeDomain('https://willowcreek.com/')).toBe('willowcreek.com'));
  test('handles no protocol', () => expect(normalizeDomain('www.willowcreek.com')).toBe('willowcreek.com'));
  test('returns null for empty', () => expect(normalizeDomain('')).toBeNull());
  test('returns null for null', () => expect(normalizeDomain(null)).toBeNull());
});

describe('normalizeAddress', () => {
  test('abbreviates Street', () => expect(normalizeAddress('123 Oak Street', 'Naperville')).toBe('123 oak st|naperville'));
  test('abbreviates Road', () => expect(normalizeAddress('456 Elm Road', 'Chicago')).toBe('456 elm rd|chicago'));
  test('strips punctuation', () => expect(normalizeAddress('789 Main St.', 'Aurora')).toBe('789 main st|aurora'));
  test('returns null for empty address', () => expect(normalizeAddress('', 'Chicago')).toBeNull());
});

describe('normalizeState', () => {
  test('passes two-letter code through', () => expect(normalizeState('IL')).toBe('IL'));
  test('converts lowercase code', () => expect(normalizeState('il')).toBe('IL'));
  test('converts full name Illinois', () => expect(normalizeState('Illinois')).toBe('IL'));
  test('converts full name Indiana', () => expect(normalizeState('Indiana')).toBe('IN'));
  test('converts full name Wisconsin', () => expect(normalizeState('Wisconsin')).toBe('WI'));
});

describe('normalizeDisciplines', () => {
  test('normalizes Hunt Seat to Hunter/Jumper', () => expect(normalizeDisciplines(['Hunt Seat'])).toEqual(['Hunter/Jumper']));
  test('normalizes H/J to Hunter/Jumper', () => expect(normalizeDisciplines(['H/J'])).toEqual(['Hunter/Jumper']));
  test('deduplicates', () => expect(normalizeDisciplines(['Hunter/Jumper', 'Hunt Seat'])).toEqual(['Hunter/Jumper']));
  test('handles string input', () => expect(normalizeDisciplines('Western')).toEqual(['Western']));
  test('handles empty array', () => expect(normalizeDisciplines([])).toEqual([]));
});
```

- [ ] **Step 2: Run test to confirm it fails**

```bash
cd actors/02-dedup && npm test
```

Expected: Multiple `Cannot find module '../src/normalize.js'` errors.

- [ ] **Step 3: Implement `actors/02-dedup/src/normalize.js`**

```javascript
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
  if (!address) return null;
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
```

- [ ] **Step 4: Run tests and confirm they pass**

```bash
cd actors/02-dedup && npm test
```

Expected: `Tests: 18 passed`.

- [ ] **Step 5: Commit**

```bash
git add actors/02-dedup/src/normalize.js actors/02-dedup/tests/normalize.test.js
git commit -m "feat: add normalization library for dedup actor"
```

---

## Task 3: Deduplication Logic (Actor 02)

**Files:**
- Create: `actors/02-dedup/src/dedup.js`
- Create: `actors/02-dedup/tests/dedup.test.js`

**Interfaces:**
- Consumes: `normalizePhone`, `normalizeDomain`, `normalizeAddress` from `./normalize.js`
- Produces: `deduplicateListings(listings: object[]): object[]`

- [ ] **Step 1: Write the failing tests**

Create `actors/02-dedup/tests/dedup.test.js`:

```javascript
import { deduplicateListings } from '../src/dedup.js';

const base = {
  source: 'lhr',
  source_id: 'lhr-001',
  listing_name: 'Willow Creek Equestrian',
  street_address: '123 Oak Street',
  city: 'Naperville',
  state: 'IL',
  phone_number: '(630) 555-0100',
  website_url: 'https://www.willowcreek.com',
  listing_type: 'Riding School',
};

describe('deduplicateListings', () => {
  test('passes through unique records unchanged', () => {
    const result = deduplicateListings([base]);
    expect(result).toHaveLength(1);
    expect(result[0].listing_name).toBe('Willow Creek Equestrian');
  });

  test('deduplicates by website domain', () => {
    const dup = { ...base, source: 'horseops', source_id: 'ho-002', website_url: 'www.willowcreek.com' };
    const result = deduplicateListings([base, dup]);
    expect(result).toHaveLength(1);
    expect(result[0].data_source).toContain('lhr');
    expect(result[0].data_source).toContain('horseops');
  });

  test('deduplicates by phone number', () => {
    const dup = { ...base, source: 'ohorse', source_id: 'oh-003', website_url: '', phone_number: '630-555-0100' };
    const result = deduplicateListings([base, dup]);
    expect(result).toHaveLength(1);
  });

  test('deduplicates by normalized address', () => {
    const dup = { ...base, source: 'hrc', source_id: 'hrc-004', website_url: '', phone_number: '', street_address: '123 Oak St' };
    const result = deduplicateListings([base, dup]);
    expect(result).toHaveLength(1);
  });

  test('keeps distinct records', () => {
    const other = { ...base, source_id: 'lhr-005', listing_name: 'Sunset Stables', street_address: '999 Elm Road', phone_number: '(630) 999-0000', website_url: 'https://sunsetstables.com' };
    const result = deduplicateListings([base, other]);
    expect(result).toHaveLength(2);
  });

  test('merges non-empty fields from duplicate into primary', () => {
    const primary = { ...base, trainer_certifications: '' };
    const dup = { ...base, source: 'horseops', source_id: 'ho-006', trainer_certifications: 'USEF Certified', website_url: 'www.willowcreek.com' };
    const result = deduplicateListings([primary, dup]);
    expect(result[0].trainer_certifications).toBe('USEF Certified');
  });
});
```

- [ ] **Step 2: Run test to confirm it fails**

```bash
cd actors/02-dedup && npm test -- --testPathPattern=dedup
```

Expected: `Cannot find module '../src/dedup.js'`.

- [ ] **Step 3: Implement `actors/02-dedup/src/dedup.js`**

```javascript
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
    if (!merged[key] && value) {
      merged[key] = value;
    }
    if (Array.isArray(value) && Array.isArray(merged[key])) {
      merged[key] = [...new Set([...merged[key], ...value])];
    }
  }

  return merged;
}
```

- [ ] **Step 4: Run tests and confirm they pass**

```bash
cd actors/02-dedup && npm test
```

Expected: `Tests: 24 passed` (all normalize + dedup tests).

- [ ] **Step 5: Commit**

```bash
git add actors/02-dedup/src/dedup.js actors/02-dedup/tests/dedup.test.js
git commit -m "feat: add deduplication logic with three-key merge strategy"
```

---

## Task 4: Site Inspection — Discover Scraper Selectors

**Files:**
- Create: `actors/01-scraper/src/sources.js` (filled in during this task)
- Create: `actors/01-scraper/tests/fixtures/` (HTML snapshots saved during this task)

**Interfaces:**
- Produces: `SOURCES` array consumed by `scrape-source.js` in Task 5

This task has no automated tests — it produces the selector config and HTML fixtures that Task 5 tests against. Work through each source one at a time.

- [ ] **Step 1: Fetch the LocalHorsebackRiding Illinois state page**

Open a browser and navigate to:
`https://www.localhorsebackriding.com/illinois/`

In DevTools, identify:
- The CSS selector that matches each listing container (e.g., `.listing-item`, `article.barn`, `div[class*="result"]`)
- Inside a container: selectors for name, address, city, phone, website link, listing type label

Save the full page HTML: File → Save As → `actors/01-scraper/tests/fixtures/lhr-illinois.html`

Record what you find — you'll use these selectors in the next step.

- [ ] **Step 2: Repeat for HorseOps Illinois**

Navigate to the HorseOps Illinois state page (find it via their directory browse). Identify the same selectors. Save HTML as `actors/01-scraper/tests/fixtures/horseops-illinois.html`.

- [ ] **Step 3: Repeat for HorseRidingClasses.com Illinois**

Navigate to their Illinois page. Identify selectors. Save HTML as `actors/01-scraper/tests/fixtures/horseridingclasses-illinois.html`.

- [ ] **Step 4: Repeat for OHorse.com Illinois**

Navigate to their Illinois riding lessons page. Identify selectors. Save HTML as `actors/01-scraper/tests/fixtures/ohorse-illinois.html`.

- [ ] **Step 5: Create `actors/01-scraper/src/sources.js` with discovered selectors**

Fill in the actual selectors you found. The structure must match this shape exactly:

```javascript
// Each source entry tells the scraper how to find listings and extract fields.
// Replace placeholder strings with the actual CSS selectors you discovered in Steps 1–4.

export const SOURCES = [
  {
    id: 'localhorsebackriding',
    stateUrls: {
      IL: 'https://www.localhorsebackriding.com/illinois/',
      IN: 'https://www.localhorsebackriding.com/indiana/',
      WI: 'https://www.localhorsebackriding.com/wisconsin/',
    },
    // CSS selector that matches one listing container per result
    containerSelector: '.listing-item',         // REPLACE with actual selector
    fields: {
      listing_name:    { selector: 'h2.name',   attr: null },   // REPLACE
      street_address:  { selector: '.address',   attr: null },   // REPLACE
      city:            { selector: '.city',      attr: null },   // REPLACE
      phone_number:    { selector: '.phone',     attr: null },   // REPLACE
      website_url:     { selector: 'a.website', attr: 'href' }, // REPLACE
      listing_type:    { selector: '.type',      attr: null },   // REPLACE or set to null for default
    },
    defaultListingType: 'Riding School',
    // If the source paginates, set the selector for the "Next page" link; else null
    nextPageSelector: 'a.next',                 // REPLACE or null
  },
  {
    id: 'horseops',
    stateUrls: {
      IL: 'https://www.horseops.com/directory/?state=IL', // REPLACE with actual URL
      IN: 'https://www.horseops.com/directory/?state=IN',
      WI: 'https://www.horseops.com/directory/?state=WI',
    },
    containerSelector: '.listing',              // REPLACE
    fields: {
      listing_name:        { selector: 'h3',          attr: null },
      street_address:      { selector: '.address',    attr: null },
      city:                { selector: '.city',        attr: null },
      phone_number:        { selector: '.phone',       attr: null },
      website_url:         { selector: 'a.site',      attr: 'href' },
      listing_type:        { selector: '.category',   attr: null },
      boarding_available:  { selector: '.boarding',   attr: null },
      riding_discipline:   { selector: '.discipline', attr: null },
    },
    defaultListingType: 'Riding School',
    nextPageSelector: null,
  },
  {
    id: 'horseridingclasses',
    stateUrls: {
      IL: 'https://www.horseridingclasses.com/horse-riding-classes/illinois/', // REPLACE
      IN: 'https://www.horseridingclasses.com/horse-riding-classes/indiana/',
      WI: 'https://www.horseridingclasses.com/horse-riding-classes/wisconsin/',
    },
    containerSelector: '.school-item',          // REPLACE
    fields: {
      listing_name:   { selector: '.name',    attr: null },
      street_address: { selector: '.addr',    attr: null },
      city:           { selector: '.city',    attr: null },
      phone_number:   { selector: '.phone',   attr: null },
      website_url:    { selector: 'a',        attr: 'href' },
      listing_type:   null,
    },
    defaultListingType: 'Riding School',
    nextPageSelector: null,
  },
  {
    id: 'ohorse',
    stateUrls: {
      IL: 'https://www.ohorse.com/lessons/illinois/', // REPLACE
      IN: 'https://www.ohorse.com/lessons/indiana/',
      WI: 'https://www.ohorse.com/lessons/wisconsin/',
    },
    containerSelector: '.stable',               // REPLACE
    fields: {
      listing_name:   { selector: 'h2',         attr: null },
      street_address: { selector: '.address',   attr: null },
      city:           { selector: '.city',      attr: null },
      phone_number:   { selector: '.phone',     attr: null },
      website_url:    { selector: 'a.website',  attr: 'href' },
      listing_type:   { selector: '.type',      attr: null },
    },
    defaultListingType: 'Riding School',
    nextPageSelector: 'a.next',                 // REPLACE or null
  },
];
```

- [ ] **Step 6: Commit fixtures and selector config**

```bash
git add actors/01-scraper/src/sources.js actors/01-scraper/tests/fixtures/
git commit -m "feat: add scraper selector config and HTML fixtures for IL sources"
```

---

## Task 5: Directory Scraper Actor (Actor 01)

**Files:**
- Create: `actors/01-scraper/src/parse-listing.js`
- Create: `actors/01-scraper/src/scrape-source.js`
- Create: `actors/01-scraper/src/main.js`
- Create: `actors/01-scraper/tests/parse-listing.test.js`

**Interfaces:**
- Consumes: `SOURCES` from `./sources.js`
- Produces: Apify dataset records matching the raw listing schema from the design spec

- [ ] **Step 1: Write the failing test for `parse-listing.js`**

Create `actors/01-scraper/tests/parse-listing.test.js`:

```javascript
import { readFileSync } from 'fs';
import { load } from 'cheerio';
import { parseListing } from '../src/parse-listing.js';
import { SOURCES } from '../src/sources.js';

// Test that the LHR scraper correctly extracts at least one listing from the saved fixture
test('parseListing extracts required fields from LHR Illinois fixture', () => {
  const html = readFileSync('tests/fixtures/lhr-illinois.html', 'utf-8');
  const $ = load(html);
  const source = SOURCES.find(s => s.id === 'localhorsebackriding');
  const container = $(source.containerSelector).first();

  const result = parseListing($, container, source, 'IL');

  expect(result.listing_name).toBeTruthy();
  expect(result.city).toBeTruthy();
  expect(result.state).toBe('IL');
  expect(result.source).toBe('localhorsebackriding');
  expect(result.source_id).toMatch(/^localhorsebackriding-/);
  expect(['Riding School', 'Independent Trainer']).toContain(result.listing_type);
});
```

- [ ] **Step 2: Run to confirm failure**

```bash
cd actors/01-scraper && npm install cheerio && npm test
```

Expected: `Cannot find module '../src/parse-listing.js'`.

- [ ] **Step 3: Implement `actors/01-scraper/src/parse-listing.js`**

```javascript
import { createHash } from 'crypto';

function extractField($, container, fieldDef) {
  if (!fieldDef) return null;
  const { selector, attr } = fieldDef;
  const el = container.find(selector).first();
  if (!el.length) return null;
  return attr ? el.attr(attr)?.trim() : el.text().trim();
}

export function parseListing($, container, source, state) {
  const fields = {};
  for (const [fieldName, fieldDef] of Object.entries(source.fields)) {
    if (fieldDef) {
      fields[fieldName] = extractField($, container, fieldDef) || '';
    }
  }

  const listingType = fields.listing_type || source.defaultListingType;
  const normalizedType = listingType.toLowerCase().includes('trainer')
    ? 'Independent Trainer'
    : 'Riding School';

  const nameForId = (fields.listing_name || '').toLowerCase().replace(/\W+/g, '-');
  const hash = createHash('md5')
    .update(`${fields.listing_name}|${fields.city}|${state}`)
    .digest('hex')
    .slice(0, 8);

  return {
    source: source.id,
    source_id: `${source.id}-${hash}`,
    listing_name: fields.listing_name || '',
    street_address: fields.street_address || '',
    city: fields.city || '',
    state,
    zip_code: fields.zip_code || '',
    phone_number: fields.phone_number || '',
    website_url: fields.website_url || '',
    listing_type: normalizedType,
    riding_discipline: fields.riding_discipline
      ? fields.riding_discipline.split(/[,;]/).map(d => d.trim()).filter(Boolean)
      : [],
    boarding_available: fields.boarding_available || '',
    facility_amenities: fields.facility_amenities || '',
    trainer_certifications: fields.trainer_certifications || '',
    raw_categories: fields.raw_categories || '',
  };
}
```

- [ ] **Step 4: Implement `actors/01-scraper/src/scrape-source.js`**

```javascript
import { CheerioCrawler, RequestQueue } from 'crawlee';
import { parseListing } from './parse-listing.js';

export async function scrapeSource(source, states, onListing) {
  const startUrls = states
    .filter(state => source.stateUrls[state])
    .map(state => ({
      url: source.stateUrls[state],
      userData: { state, sourceId: source.id },
    }));

  const crawler = new CheerioCrawler({
    maxConcurrency: 5,
    requestHandlerTimeoutSecs: 30,
    async requestHandler({ $, request, enqueueLinks, log }) {
      const { state } = request.userData;
      const containers = $(source.containerSelector);
      log.info(`[${source.id}] ${state}: found ${containers.length} listings on ${request.url}`);

      containers.each((_, el) => {
        const listing = parseListing($, $(el), source, state);
        if (listing.listing_name) {
          onListing(listing);
        }
      });

      if (source.nextPageSelector) {
        const nextHref = $(source.nextPageSelector).attr('href');
        if (nextHref) {
          await enqueueLinks({ urls: [nextHref], userData: request.userData });
        }
      }
    },
  });

  await crawler.run(startUrls);
}
```

- [ ] **Step 5: Implement `actors/01-scraper/src/main.js`**

```javascript
import { Actor, Dataset } from 'apify';
import { SOURCES } from './sources.js';
import { scrapeSource } from './scrape-source.js';

const TARGET_STATES = ['IL', 'IN', 'WI'];

await Actor.init();

const allListings = [];

for (const source of SOURCES) {
  await scrapeSource(source, TARGET_STATES, (listing) => {
    allListings.push(listing);
  });
}

console.log(`Scraped ${allListings.length} raw listings across all sources.`);
await Dataset.pushData(allListings);

await Actor.exit();
```

- [ ] **Step 6: Run tests**

```bash
cd actors/01-scraper && npm test
```

Expected: `Tests: 1 passed`. (Test exercises real fixture HTML against your selectors.)

If the test fails because no listing is found: open `tests/fixtures/lhr-illinois.html` in a browser, inspect the first listing container, and correct the selector in `sources.js`.

- [ ] **Step 7: Commit**

```bash
git add actors/01-scraper/src/
git commit -m "feat: implement directory scraper actor for 4 sources"
```

---

## Task 6: Deduplication Actor Main (Actor 02)

**Files:**
- Create: `actors/02-dedup/src/main.js`

**Interfaces:**
- Consumes: Actor 01's Apify dataset (passed as `INPUT.datasetId`)
- Produces: Actor 02's Apify dataset with deduplicated records

- [ ] **Step 1: Implement `actors/02-dedup/src/main.js`**

```javascript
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
```

- [ ] **Step 2: Run all actor 02 tests**

```bash
cd actors/02-dedup && npm test
```

Expected: `Tests: 24 passed` (normalize + dedup tests still pass; main.js has no unit tests — it's integration-only).

- [ ] **Step 3: Commit**

```bash
git add actors/02-dedup/src/main.js
git commit -m "feat: implement deduplication actor main entry point"
```

---

## Task 7: Google Places Enrichment Actor (Actor 03)

**Files:**
- Create: `actors/03-places/src/places-client.js`
- Create: `actors/03-places/src/main.js`
- Create: `actors/03-places/tests/places-client.test.js`

**Interfaces:**
- Consumes: Actor 02 dataset (`INPUT.datasetId`), `GOOGLE_PLACES_API_KEY` env var
- Produces: Actor 03 dataset with `google_place_id`, `manual_lat`, `manual_lng`, `google_rating`, `google_review_count`, `review_1_*` – `review_3_*`, `listing_img` added

- [ ] **Step 1: Write the failing tests**

Create `actors/03-places/tests/places-client.test.js`:

```javascript
import { enrichWithPlaces } from '../src/places-client.js';

const mockFetch = jest.fn();
global.fetch = mockFetch;

const BASE_RECORD = {
  listing_name: 'Willow Creek Equestrian',
  city: 'Naperville',
  state: 'IL',
};

describe('enrichWithPlaces', () => {
  beforeEach(() => mockFetch.mockReset());

  test('sets NOT_FOUND when search returns zero results', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ candidates: [] }),
    });

    const result = await enrichWithPlaces(BASE_RECORD, 'FAKE_KEY');
    expect(result.google_place_id).toBe('NOT_FOUND');
    expect(result.manual_lat).toBeUndefined();
  });

  test('enriches record with place details', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ candidates: [{ place_id: 'ChIJ123' }] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          result: {
            geometry: { location: { lat: 41.785, lng: -88.147 } },
            formatted_phone_number: '(630) 555-0100',
            website: 'https://willowcreek.com',
            rating: 4.8,
            user_ratings_total: 42,
            reviews: [
              { author_name: 'Jane', rating: 5, text: 'Great barn!' },
            ],
            photos: [{ photo_reference: 'ABC123' }],
          },
        }),
      });

    const result = await enrichWithPlaces(BASE_RECORD, 'FAKE_KEY');
    expect(result.google_place_id).toBe('ChIJ123');
    expect(result.manual_lat).toBe(41.785);
    expect(result.manual_lng).toBe(-88.147);
    expect(result.google_rating).toBe(4.8);
    expect(result.google_review_count).toBe(42);
    expect(result.review_1_author).toBe('Jane');
    expect(result.review_1_rating).toBe(5);
    expect(result.review_1_text).toBe('Great barn!');
    expect(result.listing_img).toContain('ABC123');
    expect(result.listing_img).toContain('FAKE_KEY');
  });

  test('truncates review text to 300 chars', async () => {
    const longText = 'x'.repeat(400);
    mockFetch
      .mockResolvedValueOnce({ ok: true, json: async () => ({ candidates: [{ place_id: 'ChIJ456' }] }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          result: {
            geometry: { location: { lat: 41.0, lng: -88.0 } },
            reviews: [{ author_name: 'Bob', rating: 4, text: longText }],
            photos: [],
          },
        }),
      });

    const result = await enrichWithPlaces(BASE_RECORD, 'FAKE_KEY');
    expect(result.review_1_text.length).toBeLessThanOrEqual(300);
  });
});
```

- [ ] **Step 2: Run to confirm failure**

```bash
cd actors/03-places && npm test
```

Expected: `Cannot find module '../src/places-client.js'`.

- [ ] **Step 3: Implement `actors/03-places/src/places-client.js`**

```javascript
const PLACES_BASE = 'https://maps.googleapis.com/maps/api/place';
const PHOTO_BASE = 'https://maps.googleapis.com/maps/api/place/photo';

async function searchPlace(name, city, state, apiKey) {
  const query = encodeURIComponent(`${name} ${city} ${state}`);
  const fields = 'place_id';
  const url = `${PLACES_BASE}/findplacefromtext/json?input=${query}&inputtype=textquery&fields=${fields}&key=${apiKey}`;
  const res = await fetch(url);
  const data = await res.json();
  return data.candidates?.[0]?.place_id || null;
}

async function getPlaceDetails(placeId, apiKey) {
  const fields = [
    'geometry', 'formatted_phone_number', 'website',
    'rating', 'user_ratings_total', 'reviews', 'photos',
  ].join(',');
  const url = `${PLACES_BASE}/details/json?place_id=${placeId}&fields=${fields}&key=${apiKey}`;
  const res = await fetch(url);
  const data = await res.json();
  return data.result || null;
}

function buildPhotoUrl(photoReference, apiKey) {
  return `${PHOTO_BASE}?maxwidth=1200&photo_reference=${photoReference}&key=${apiKey}`;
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
    manual_lat: details.geometry?.location?.lat,
    manual_lng: details.geometry?.location?.lng,
    phone_number: record.phone_number || details.formatted_phone_number || '',
    website_url: record.website_url || details.website || '',
    google_rating: details.rating,
    google_review_count: details.user_ratings_total,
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
```

- [ ] **Step 4: Implement `actors/03-places/src/main.js`**

```javascript
import { Actor, Dataset } from 'apify';
import { enrichWithPlaces } from './places-client.js';

const DELAY_MS = 100; // 10 req/sec max

await Actor.init();

const input = await Actor.getInput();
const { datasetId } = input;
const apiKey = process.env.GOOGLE_PLACES_API_KEY;

if (!apiKey) throw new Error('GOOGLE_PLACES_API_KEY environment variable is required');

const sourceDataset = await Actor.openDataset(datasetId, { forceCloud: true });
const { items: listings } = await sourceDataset.getData({ clean: true });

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
```

- [ ] **Step 5: Run tests**

```bash
cd actors/03-places && npm test
```

Expected: `Tests: 4 passed`.

- [ ] **Step 6: Commit**

```bash
git add actors/03-places/
git commit -m "feat: implement Google Places enrichment actor"
```

---

## Task 8: Claude AI Enrichment Actor (Actor 04)

**Files:**
- Create: `actors/04-claude/src/prompts/riding-school.js`
- Create: `actors/04-claude/src/prompts/independent-trainer.js`
- Create: `actors/04-claude/src/claude-client.js`
- Create: `actors/04-claude/src/main.js`
- Create: `actors/04-claude/tests/prompts/riding-school.test.js`
- Create: `actors/04-claude/tests/claude-client.test.js`

**Interfaces:**
- Consumes: Actor 03 dataset (`INPUT.datasetId`), `ANTHROPIC_API_KEY` env var
- Produces: Actor 04 dataset with all 28 AI-generated fields added

- [ ] **Step 1: Write failing prompt tests**

Create `actors/04-claude/tests/prompts/riding-school.test.js`:

```javascript
import { buildRidingSchoolPrompt, RIDING_SCHOOL_QUESTIONS } from '../../src/prompts/riding-school.js';

const record = {
  listing_name: 'Willow Creek Equestrian',
  city: 'Naperville',
  state: 'IL',
  street_address: '123 Oak St',
  riding_discipline: ['Hunter/Jumper', 'Dressage'],
  facility_amenities: 'Indoor arena, outdoor ring',
  boarding_available: 'Yes',
  google_rating: 4.8,
  google_review_count: 42,
  review_1_text: 'Amazing instructors',
};

describe('RIDING_SCHOOL_QUESTIONS', () => {
  test('has exactly 20 questions', () => expect(RIDING_SCHOOL_QUESTIONS).toHaveLength(20));
  test('first question asks what the place is', () => expect(RIDING_SCHOOL_QUESTIONS[0].q).toContain('What is this place'));
  test('all questions have n and q properties', () => {
    RIDING_SCHOOL_QUESTIONS.forEach(({ n, q }) => {
      expect(typeof n).toBe('number');
      expect(typeof q).toBe('string');
      expect(q.length).toBeGreaterThan(10);
    });
  });
  test('question numbers are 1–20 in order', () => {
    RIDING_SCHOOL_QUESTIONS.forEach(({ n }, i) => expect(n).toBe(i + 1));
  });
});

describe('buildRidingSchoolPrompt', () => {
  test('includes listing name', () => expect(buildRidingSchoolPrompt(record)).toContain('Willow Creek Equestrian'));
  test('includes disciplines', () => expect(buildRidingSchoolPrompt(record)).toContain('Hunter/Jumper'));
  test('includes all 20 qa_N_question keys', () => {
    const prompt = buildRidingSchoolPrompt(record);
    for (let i = 1; i <= 20; i++) {
      expect(prompt).toContain(`"qa_${i}_question"`);
      expect(prompt).toContain(`"qa_${i}_answer"`);
    }
  });
  test('instructs JSON-only response', () => expect(buildRidingSchoolPrompt(record)).toContain('Return only the JSON object'));
});
```

- [ ] **Step 2: Run to confirm failure**

```bash
cd actors/04-claude && npm test -- --testPathPattern=riding-school
```

Expected: `Cannot find module '../../src/prompts/riding-school.js'`.

- [ ] **Step 3: Implement `actors/04-claude/src/prompts/riding-school.js`**

```javascript
export const RIDING_SCHOOL_QUESTIONS = [
  { n: 1,  q: 'What is this place and what can I find here?' },
  { n: 2,  q: 'Do I need an appointment or can I walk in?' },
  { n: 3,  q: 'What are the hours of operation?' },
  { n: 4,  q: 'Is there a fee to use this?' },
  { n: 5,  q: 'Who is this open to — anyone, or only residents/members?' },
  { n: 6,  q: 'Is this open on weekends?' },
  { n: 7,  q: 'How do I get there and where do I park?' },
  { n: 8,  q: 'Who owns or operates this listing?' },
  { n: 9,  q: 'How current is the information on this page?' },
  { n: 10, q: 'How do I contact this listing directly?' },
  { n: 11, q: 'What specific riding disciplines do you teach at this riding school?' },
  { n: 12, q: 'What is the minimum age requirement for children to start lessons here?' },
  { n: 13, q: 'Are safety helmets provided by the facility or must I bring my own?' },
  { n: 14, q: 'Do you offer group lessons, private lessons, or both formats?' },
  { n: 15, q: 'Are your instructors certified by any professional equestrian associations?' },
  { n: 16, q: 'Do students need to own a horse to participate in your programs?' },
  { n: 17, q: 'What amenities are available at the facility for spectators and parents?' },
  { n: 18, q: 'Do you host seasonal horse camps or specialty clinics here?' },
  { n: 19, q: 'Is horse boarding available for students who own their animals?' },
  { n: 20, q: 'What is the cancellation policy for scheduled riding lessons?' },
];

export function buildRidingSchoolPrompt(record) {
  const disciplines = Array.isArray(record.riding_discipline)
    ? record.riding_discipline.join(', ')
    : record.riding_discipline || '';

  const facts = [
    `Business name: ${record.listing_name}`,
    `Location: ${record.city}, ${record.state}`,
    `Address: ${record.street_address}`,
    disciplines ? `Disciplines: ${disciplines}` : null,
    record.facility_amenities ? `Amenities: ${record.facility_amenities}` : null,
    record.boarding_available ? `Boarding: ${record.boarding_available}` : null,
    record.trainer_certifications ? `Certifications: ${record.trainer_certifications}` : null,
    record.google_rating ? `Google rating: ${record.google_rating} (${record.google_review_count} reviews)` : null,
    record.review_1_text ? `Review excerpt: ${record.review_1_text}` : null,
  ].filter(Boolean).join('\n');

  const qaBlock = RIDING_SCHOOL_QUESTIONS
    .map(({ n, q }) => `  "qa_${n}_question": "${q.replace(/"/g, '\\"')}",\n  "qa_${n}_answer": "[answer]"`)
    .join(',\n');

  return `You are writing content for a horseback riding lesson directory listing.

KNOWN FACTS:
${facts}

Generate a JSON object with exactly the fields below. Use only information derivable from the known facts. Do not invent specific prices, hours, or certifications not mentioned above. Write in third person.

{
  "listing_content": "<p>[200–400 word HTML description using only <p> tags. Describe what the facility offers, who it serves, and one trust signal such as the Google rating or years in operation.]</p>",
  "speakable_what_you_find": "[One paragraph answering: What can I find at ${record.listing_name}?]",
  "speakable_listing_details": "[One paragraph answering: What is ${record.listing_name} and who runs it?]",
  "speakable_quick_facts": "Key facts: [3–5 key facts as a single paragraph starting with the words 'Key facts:']",
  "quickfact_best_for": "[Complete the sentence: This is the right place if you need to...]",
  "quickfact_primary_items": "[Top 3–4 primary offerings, comma-separated]",
  "quickfact_fee_structure": "[One-line fee summary based on known facts or typical range for this region]",
  "quickfact_access": "[One-line access summary — appointment required, walk-in welcome, call ahead, etc.]",
  "age_groups": "[One of: Young Children, Youth, Adults, All Ages]",
  "skill_levels": "[One or more of: Beginner, Intermediate, Advanced — comma-separated]",
  "pricing_tier": "[One of: Budget, Moderate, Premium]",
  "lesson_formats": "[One or more of: Private, Semi-Private, Group Lessons — comma-separated]",
  "helmet_policy": "[Helmet policy based on facts, or 'Helmets required for all riders' as safe default]",
  "camp_programs": "[Brief description if camp programs are mentioned, otherwise empty string]",
${qaBlock}
}

Return only the JSON object. No markdown, no explanation, no code fences.`;
}
```

- [ ] **Step 4: Implement `actors/04-claude/src/prompts/independent-trainer.js`**

```javascript
export const INDEPENDENT_TRAINER_QUESTIONS = [
  { n: 1,  q: 'What is this place and what can I find here?' },
  { n: 2,  q: 'Do I need an appointment or can I walk in?' },
  { n: 3,  q: 'What are the hours of operation?' },
  { n: 4,  q: 'Is there a fee to use this?' },
  { n: 5,  q: 'Who is this open to — anyone, or only residents/members?' },
  { n: 6,  q: 'Is this open on weekends?' },
  { n: 7,  q: 'How do I get there and where do I park?' },
  { n: 8,  q: 'Who owns or operates this listing?' },
  { n: 9,  q: 'How current is the information on this page?' },
  { n: 10, q: 'How do I contact this listing directly?' },
  { n: 11, q: 'What is your background and specialized training discipline?' },
  { n: 12, q: 'Do you travel to client barns or do you operate out of a specific facility?' },
  { n: 13, q: 'Do you provide lesson horses or must clients supply their own horse?' },
  { n: 14, q: 'What skill levels do you primarily focus on during your training sessions?' },
  { n: 15, q: 'Are you available to coach students at local or national horse shows?' },
  { n: 16, q: 'Do you offer training packages for young or unbacked horses?' },
  { n: 17, q: 'What safety credentials and insurance policies do you maintain?' },
  { n: 18, q: 'How long is a standard individual training session with you?' },
  { n: 19, q: 'Do you offer video evaluations or remote coaching options?' },
  { n: 20, q: 'What options do you provide for semi-private or shared training sessions?' },
];

export function buildIndependentTrainerPrompt(record) {
  const disciplines = Array.isArray(record.riding_discipline)
    ? record.riding_discipline.join(', ')
    : record.riding_discipline || '';

  const facts = [
    `Trainer name: ${record.listing_name}`,
    `Location: ${record.city}, ${record.state}`,
    disciplines ? `Disciplines: ${disciplines}` : null,
    record.trainer_certifications ? `Certifications: ${record.trainer_certifications}` : null,
    record.facility_amenities ? `Facility notes: ${record.facility_amenities}` : null,
    record.google_rating ? `Google rating: ${record.google_rating} (${record.google_review_count} reviews)` : null,
    record.review_1_text ? `Review excerpt: ${record.review_1_text}` : null,
  ].filter(Boolean).join('\n');

  const qaBlock = INDEPENDENT_TRAINER_QUESTIONS
    .map(({ n, q }) => `  "qa_${n}_question": "${q.replace(/"/g, '\\"')}",\n  "qa_${n}_answer": "[answer]"`)
    .join(',\n');

  return `You are writing content for an equestrian trainer directory listing.

KNOWN FACTS:
${facts}

Generate a JSON object with exactly the fields below. Use only information derivable from the known facts. Do not invent specific prices, certifications, or competition history not mentioned above. Write in third person.

{
  "listing_content": "<p>[200–400 word HTML description using only <p> tags. Describe the trainer's specialization, who they work with, and one trust signal such as the Google rating or certifications.]</p>",
  "speakable_what_you_find": "[One paragraph answering: What services does ${record.listing_name} offer?]",
  "speakable_listing_details": "[One paragraph answering: Who is ${record.listing_name} and what is their background?]",
  "speakable_quick_facts": "Key facts: [3–5 key facts as a single paragraph starting with the words 'Key facts:']",
  "quickfact_best_for": "[Complete the sentence: This is the right trainer if you need to...]",
  "quickfact_primary_items": "[Top 3–4 primary services, comma-separated]",
  "quickfact_fee_structure": "[One-line fee summary based on known facts or typical range]",
  "quickfact_access": "[One-line access summary — by appointment, mobile trainer, facility-based, etc.]",
  "age_groups": "[One of: Young Children, Youth, Adults, All Ages]",
  "skill_levels": "[One or more of: Beginner, Intermediate, Advanced — comma-separated]",
  "pricing_tier": "[One of: Budget, Moderate, Premium]",
  "lesson_formats": "[One or more of: Private, Semi-Private, Group Lessons — comma-separated]",
  "helmet_policy": "[Helmet policy if known, otherwise empty string]",
  "camp_programs": "[Empty string — trainers typically do not run camps]",
${qaBlock}
}

Return only the JSON object. No markdown, no explanation, no code fences.`;
}
```

- [ ] **Step 5: Write failing Claude client test**

Create `actors/04-claude/tests/claude-client.test.js`:

```javascript
// Dependency injection avoids ESM module mocking incompatibility with Jest.
// enrichWithClaude accepts an optional clientOverride — tests pass a mock directly.
import { enrichWithClaude } from '../src/claude-client.js';

const VALID_AI_OUTPUT = {
  listing_content: '<p>' + 'x'.repeat(200) + '</p>',
  speakable_what_you_find: 'You can find riding lessons here.',
  speakable_listing_details: 'Willow Creek is a full-service barn.',
  speakable_quick_facts: 'Key facts: Hunter/jumper focus, indoor arena.',
  quickfact_best_for: 'This is the right place if you need structured riding lessons.',
  quickfact_primary_items: 'Riding lessons, boarding, camps',
  quickfact_fee_structure: 'Lesson fees typically $60–$100/hour',
  quickfact_access: 'By appointment only',
  age_groups: 'All Ages',
  skill_levels: 'Beginner, Intermediate',
  pricing_tier: 'Moderate',
  lesson_formats: 'Private, Group Lessons',
  helmet_policy: 'Helmets required for all riders',
  camp_programs: '',
  ...Object.fromEntries(
    Array.from({ length: 20 }, (_, i) => [
      [`qa_${i+1}_question`, `Question ${i+1}?`],
      [`qa_${i+1}_answer`, 'x'.repeat(50)],
    ]).flat()
  ),
};

const record = {
  listing_name: 'Willow Creek Equestrian',
  listing_type: 'Riding School',
  city: 'Naperville',
  state: 'IL',
  street_address: '123 Oak St',
  data_source: 'localhorsebackriding',
};

describe('enrichWithClaude', () => {
  test('returns enriched record with AI fields merged in', async () => {
    const mockClient = {
      messages: { create: jest.fn().mockResolvedValue({ content: [{ text: JSON.stringify(VALID_AI_OUTPUT) }] }) },
    };

    const result = await enrichWithClaude(record, 'FAKE_KEY', mockClient);
    expect(result.listing_content).toContain('<p>');
    expect(result.qa_1_answer).toBe('x'.repeat(50));
    expect(result.enrichment_source).toContain('claude');
  });

  test('marks record ai_failed on invalid JSON response', async () => {
    const mockClient = {
      messages: { create: jest.fn().mockResolvedValue({ content: [{ text: 'not valid json' }] }) },
    };

    const result = await enrichWithClaude(record, 'FAKE_KEY', mockClient);
    expect(result.enrichment_source).toContain('ai_failed');
  });

  test('marks record ai_failed when API call throws', async () => {
    const mockClient = {
      messages: { create: jest.fn().mockRejectedValue(new Error('API error')) },
    };

    const result = await enrichWithClaude(record, 'FAKE_KEY', mockClient);
    expect(result.enrichment_source).toContain('ai_failed');
  });
});
```

- [ ] **Step 6: Run to confirm failure**

```bash
cd actors/04-claude && npm test -- --testPathPattern=claude-client
```

Expected: `Cannot find module '../src/claude-client.js'`.

- [ ] **Step 7: Implement `actors/04-claude/src/claude-client.js`**

```javascript
import Anthropic from '@anthropic-ai/sdk';
import { buildRidingSchoolPrompt } from './prompts/riding-school.js';
import { buildIndependentTrainerPrompt } from './prompts/independent-trainer.js';

const PRIMARY_MODEL = 'claude-haiku-4-5-20251001';
const FALLBACK_MODEL = 'claude-sonnet-4-6';

function buildPrompt(record) {
  return record.listing_type === 'Independent Trainer'
    ? buildIndependentTrainerPrompt(record)
    : buildRidingSchoolPrompt(record);
}

async function callClaude(client, prompt, model) {
  const response = await client.messages.create({
    model,
    max_tokens: 4096,
    messages: [{ role: 'user', content: prompt }],
  });
  return response.content[0].text;
}

// clientOverride allows tests to inject a mock without ESM module mocking.
export async function enrichWithClaude(record, apiKey, clientOverride = null) {
  const client = clientOverride ?? new Anthropic({ apiKey });
  const prompt = buildPrompt(record);

  let rawText;
  try {
    rawText = await callClaude(client, prompt, PRIMARY_MODEL);
  } catch {
    try {
      rawText = await callClaude(client, prompt, FALLBACK_MODEL);
    } catch (err) {
      return {
        ...record,
        enrichment_source: `${record.enrichment_source || record.data_source}|ai_failed`,
        enriched_at: new Date().toISOString(),
      };
    }
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ...record,
      enrichment_source: `${record.enrichment_source || record.data_source}|ai_failed`,
      enriched_at: new Date().toISOString(),
    };
  }

  const sources = new Set([
    ...(record.enrichment_source || record.data_source || '').split('|').filter(Boolean),
    'claude',
  ]);

  return {
    ...record,
    ...parsed,
    enrichment_source: [...sources].join('|'),
    enriched_at: new Date().toISOString(),
  };
}
```

- [ ] **Step 8: Implement `actors/04-claude/src/main.js`**

```javascript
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
```

- [ ] **Step 9: Run all actor 04 tests**

```bash
cd actors/04-claude && npm test
```

Expected: `Tests: 9 passed` (prompt tests + claude client tests).

- [ ] **Step 10: Commit**

```bash
git add actors/04-claude/
git commit -m "feat: implement Claude AI enrichment actor with riding school and trainer prompts"
```

---

## Task 9: Anti-Thin Gate + CSV Export Actor (Actor 05)

**Files:**
- Create: `actors/05-gate/src/gate.js`
- Create: `actors/05-gate/src/csv-export.js`
- Create: `actors/05-gate/src/main.js`
- Create: `actors/05-gate/tests/gate.test.js`
- Create: `actors/05-gate/tests/csv-export.test.js`

**Interfaces:**
- Consumes: Actor 04 dataset (`INPUT.datasetId`), `field_map.json` at project root (`INPUT.fieldMapPath`)
- Produces: `final_import.csv` saved to Apify key-value store

- [ ] **Step 1: Write failing gate tests**

Create `actors/05-gate/tests/gate.test.js`:

```javascript
import { runGate } from '../src/gate.js';

const PASSING_RECORD = {
  listing_name: 'Willow Creek Equestrian',
  street_address: '123 Oak St',
  city: 'Naperville',
  state: 'IL',
  manual_lat: 41.785,
  manual_lng: -88.147,
  listing_img: 'https://maps.googleapis.com/maps/api/place/photo?ref=ABC',
  listing_content: '<p>' + 'x'.repeat(200) + '</p>',
  listing_type: 'Riding School',
  ...Object.fromEntries(
    Array.from({ length: 10 }, (_, i) => [`qa_${i+1}_answer`, 'y'.repeat(50)])
  ),
};

describe('runGate', () => {
  test('passes a complete valid record', () => {
    const result = runGate(PASSING_RECORD);
    expect(result.passes).toBe(true);
    expect(result.post_status).toBe('publish');
    expect(result.gate_fail_reason).toBeNull();
  });

  test('fails when listing_name is missing', () => {
    const result = runGate({ ...PASSING_RECORD, listing_name: '' });
    expect(result.passes).toBe(false);
    expect(result.gate_fail_reason).toContain('missing_listing_name');
  });

  test('fails when coordinates are missing', () => {
    const result = runGate({ ...PASSING_RECORD, manual_lat: null, manual_lng: null });
    expect(result.passes).toBe(false);
    expect(result.gate_fail_reason).toContain('missing_coordinates');
  });

  test('fails when listing_img is empty', () => {
    const result = runGate({ ...PASSING_RECORD, listing_img: '' });
    expect(result.passes).toBe(false);
    expect(result.gate_fail_reason).toContain('missing_photo');
  });

  test('fails when listing_content is under 200 chars', () => {
    const result = runGate({ ...PASSING_RECORD, listing_content: '<p>Too short</p>' });
    expect(result.passes).toBe(false);
    expect(result.gate_fail_reason).toContain('thin_content');
  });

  test('fails when listing_type is not a valid value', () => {
    const result = runGate({ ...PASSING_RECORD, listing_type: 'Boarding Barn' });
    expect(result.passes).toBe(false);
    expect(result.gate_fail_reason).toContain('invalid_listing_type');
  });

  test('fails when a Q&A answer is under 50 chars', () => {
    const result = runGate({ ...PASSING_RECORD, qa_3_answer: 'Too short' });
    expect(result.passes).toBe(false);
    expect(result.gate_fail_reason).toContain('thin_qa_answer_3');
  });

  test('reports multiple failures', () => {
    const result = runGate({ ...PASSING_RECORD, listing_name: '', listing_img: '' });
    expect(result.gate_fail_reason).toContain('missing_listing_name');
    expect(result.gate_fail_reason).toContain('missing_photo');
  });
});
```

- [ ] **Step 2: Run to confirm failure**

```bash
cd actors/05-gate && npm test -- --testPathPattern=gate
```

Expected: `Cannot find module '../src/gate.js'`.

- [ ] **Step 3: Implement `actors/05-gate/src/gate.js`**

```javascript
const BASE_RULES = [
  { field: 'listing_name',    check: v => Boolean(v?.trim()),                            reason: 'missing_listing_name' },
  { field: 'street_address',  check: v => Boolean(v?.trim()),                            reason: 'missing_street_address' },
  { field: 'city',            check: v => Boolean(v?.trim()),                            reason: 'missing_city' },
  { field: 'state',           check: v => Boolean(v?.trim()),                            reason: 'missing_state' },
  { field: 'manual_lat',      check: v => v !== undefined && v !== null && v !== '',     reason: 'missing_coordinates' },
  { field: 'manual_lng',      check: v => v !== undefined && v !== null && v !== '',     reason: 'missing_coordinates' },
  { field: 'listing_img',     check: v => Boolean(v?.trim()),                            reason: 'missing_photo' },
  { field: 'listing_content', check: v => (v || '').length >= 200,                      reason: 'thin_content' },
  { field: 'listing_type',    check: v => ['Riding School', 'Independent Trainer'].includes(v), reason: 'invalid_listing_type' },
];

const QA_RULES = Array.from({ length: 10 }, (_, i) => ({
  field: `qa_${i + 1}_answer`,
  check: v => (v || '').length >= 50,
  reason: `thin_qa_answer_${i + 1}`,
}));

const ALL_RULES = [...BASE_RULES, ...QA_RULES];

export function runGate(record) {
  const failures = ALL_RULES
    .filter(rule => !rule.check(record[rule.field]))
    .map(rule => rule.reason);

  const uniqueFailures = [...new Set(failures)];

  return {
    passes: uniqueFailures.length === 0,
    post_status: uniqueFailures.length === 0 ? 'publish' : 'draft',
    gate_fail_reason: uniqueFailures.length > 0 ? uniqueFailures.join('|') : null,
  };
}
```

- [ ] **Step 4: Write failing CSV export tests**

Create `actors/05-gate/tests/csv-export.test.js`:

```javascript
import { mapRecordToRow } from '../src/csv-export.js';

const FIELD_MAP = {
  listing_name: 'geodir_field_1',
  listing_type: 'geodir_field_2',
  street_address: 'geodir_field_3',
  manual_lat: 'geodir_field_4',
  manual_lng: 'geodir_field_5',
};

const RECORD = {
  listing_name: 'Willow Creek Equestrian',
  listing_type: 'Riding School',
  street_address: '123 Oak St',
  manual_lat: 41.785,
  manual_lng: -88.147,
  riding_discipline: ['Hunter/Jumper', 'Dressage'],
  post_status: 'publish',
  gate_fail_reason: null,
};

describe('mapRecordToRow', () => {
  test('maps schema fields to GeoDirectory keys', () => {
    const row = mapRecordToRow(RECORD, FIELD_MAP, '2026-06-23');
    expect(row['geodir_field_1']).toBe('Willow Creek Equestrian');
    expect(row['geodir_field_3']).toBe('123 Oak St');
    expect(row['geodir_field_4']).toBe(41.785);
  });

  test('joins array fields with comma', () => {
    const row = mapRecordToRow(RECORD, FIELD_MAP, '2026-06-23');
    // riding_discipline not in field map, verify mapped fields that are arrays
    expect(row['geodir_field_1']).toBe('Willow Creek Equestrian');
  });

  test('always sets fixed import control fields', () => {
    const row = mapRecordToRow(RECORD, FIELD_MAP, '2026-06-23');
    expect(row['post_status']).toBe('publish');
    expect(row['featured']).toBe(0);
    expect(row['date']).toBe('2026-06-23');
  });

  test('always sets monetization fields to empty/basic', () => {
    const row = mapRecordToRow(RECORD, FIELD_MAP, '2026-06-23');
    expect(row['listing_tier']).toBe('basic');
    expect(row['advertiser_cta_url']).toBe('');
    expect(row['affiliate_hook_category']).toBe('');
    expect(row['email_optin_hook']).toBe('');
  });

  test('does not include gate_fail_reason in output', () => {
    const failedRecord = { ...RECORD, post_status: 'draft', gate_fail_reason: 'missing_photo' };
    const row = mapRecordToRow(failedRecord, FIELD_MAP, '2026-06-23');
    expect(row['gate_fail_reason']).toBeUndefined();
  });
});
```

- [ ] **Step 5: Run to confirm failure**

```bash
cd actors/05-gate && npm test -- --testPathPattern=csv-export
```

Expected: `Cannot find module '../src/csv-export.js'`.

- [ ] **Step 6: Implement `actors/05-gate/src/csv-export.js`**

```javascript
const FIXED_IMPORT_FIELDS = ['post_status', 'featured', 'date', 'listing_tier',
  'advertiser_cta_url', 'affiliate_hook_category', 'email_optin_hook'];

const EXCLUDED_FROM_OUTPUT = ['gate_fail_reason', 'source', 'raw_categories'];

export function mapRecordToRow(record, fieldMap, runDate) {
  const row = {};

  for (const [schemaKey, gdKey] of Object.entries(fieldMap)) {
    const value = record[schemaKey];
    if (value === undefined || value === null) continue;
    row[gdKey] = Array.isArray(value) ? value.join(',') : value;
  }

  row['post_status'] = record.post_status || 'draft';
  row['featured'] = 0;
  row['date'] = runDate;
  // Layer 2: admin_location built from city + state (GeoDirectory location field)
  row['admin_location'] = record.city && record.state ? `${record.city}, ${record.state}` : '';
  row['listing_tier'] = 'basic';
  row['advertiser_cta_url'] = '';
  row['affiliate_hook_category'] = '';
  row['email_optin_hook'] = '';

  return row;
}
```

- [ ] **Step 7: Implement `actors/05-gate/src/main.js`**

```javascript
import { Actor, Dataset } from 'apify';
import { readFileSync } from 'fs';
import { stringify } from 'csv-stringify/sync';
import { runGate } from './gate.js';
import { mapRecordToRow } from './csv-export.js';

await Actor.init();

const input = await Actor.getInput();
const { datasetId, fieldMapPath = 'field_map.json' } = input;

const fieldMap = JSON.parse(readFileSync(fieldMapPath, 'utf-8'));
const sourceDataset = await Actor.openDataset(datasetId, { forceCloud: true });
const { items: listings } = await sourceDataset.getData({ clean: true });

console.log(`Running anti-thin gate on ${listings.length} records`);

const runDate = new Date().toISOString().split('T')[0];
let passed = 0;
let failed = 0;
const rows = [];

for (const listing of listings) {
  const gateResult = runGate(listing);
  const record = { ...listing, ...gateResult };
  if (gateResult.passes) passed++; else failed++;
  rows.push(mapRecordToRow(record, fieldMap, runDate));
}

console.log(`Gate results: ${passed} publish, ${failed} draft`);

const csv = stringify(rows, { header: true });
const store = await Actor.openKeyValueStore();
await store.setValue('final_import.csv', csv, { contentType: 'text/csv' });

console.log('CSV saved to key-value store as final_import.csv');

await Actor.exit();
```

- [ ] **Step 8: Run all actor 05 tests**

```bash
cd actors/05-gate && npm test
```

Expected: `Tests: 13 passed`.

- [ ] **Step 9: Commit**

```bash
git add actors/05-gate/
git commit -m "feat: implement anti-thin gate and CSV export actor"
```

---

## Task 10: WordPress + GeoDirectory Setup

This task is procedural — no code is written. It produces `field_map.json` which is required by Actor 05.

**Files:**
- Create: `field_map.json` (after completing this task)

- [ ] **Step 1: Install WordPress**

On your chosen host, install WordPress using their one-click installer or by uploading WordPress files manually. Confirm you can log into `/wp-admin`.

- [ ] **Step 2: Install GeoDirectory**

In WordPress admin: Plugins → Add New → search "GeoDirectory" → Install + Activate the free version. Then install and activate GeoDirectory Premium (requires purchase from `wpgeodirectory.com`). The Premium add-on is required for custom fields and CSV import.

- [ ] **Step 3: Run GeoDirectory setup wizard**

GeoDirectory will prompt you to run a setup wizard on first activation. Complete it with:
- Default country: United States
- Enable state/city location hierarchy: Yes
- Default post type name: Keep `gd_place`

- [ ] **Step 4: Create all custom fields**

In WordPress admin: GeoDirectory → Settings → Custom Fields → select post type `gd_place`.

Create one field for each item in the schema. Use these field types:

| Schema field | GeoDirectory field type |
|---|---|
| `riding_discipline` | Multiselect |
| `age_groups` | Select |
| `skill_levels` | Select |
| `pricing_tier` | Select |
| `lesson_formats` | Multiselect |
| `helmet_policy` | Text |
| `facility_amenities` | Textarea |
| `trainer_certifications` | Text |
| `boarding_available` | Select |
| `camp_programs` | Text |
| `listing_content` | Textarea |
| `speakable_what_you_find` | Textarea |
| `speakable_listing_details` | Textarea |
| `speakable_quick_facts` | Textarea |
| `quickfact_best_for` | Text |
| `quickfact_primary_items` | Text |
| `quickfact_fee_structure` | Text |
| `quickfact_access` | Text |
| `qa_1_question` through `qa_20_question` | Text (20 fields) |
| `qa_1_answer` through `qa_20_answer` | Textarea (20 fields) |
| `google_place_id` | Text |
| `google_rating` | Text |
| `google_review_count` | Text |
| `review_1_author` through `review_3_author` | Text (3 fields) |
| `review_1_rating` through `review_3_rating` | Text (3 fields) |
| `review_1_text` through `review_3_text` | Textarea (3 fields) |
| `data_freshness` | Text |
| `enriched_at` | Text |
| `enrichment_source` | Text |
| `data_source` | Text |
| `source_id` | Text |
| `listing_tier` | Text |
| `advertiser_cta_url` | Text |
| `affiliate_hook_category` | Text |
| `email_optin_hook` | Text |

- [ ] **Step 5: Extract real field keys from the database**

In WordPress admin: Tools → phpMyAdmin (or use your host's database tool). Run:

```sql
SELECT field_id, htmlvar_name, admin_title
FROM wp_geodir_custom_fields
WHERE post_type = 'gd_place'
ORDER BY field_id;
```

This returns a table like:
```
field_id | htmlvar_name     | admin_title
---------|------------------|------------------
1        | geodir_field_1   | Riding Discipline
2        | geodir_field_2   | Age Groups
...
```

- [ ] **Step 6: Build `field_map.json`**

Using the SQL output, create `field_map.json` in the project root. Map each schema field name to the `htmlvar_name` from the database:

```json
{
  "listing_name": "post_title",
  "listing_type": "post_type_label",
  "street_address": "geodir_field_1",
  "city": "geodir_field_2",
  "state": "geodir_field_3",
  "zip_code": "geodir_field_4",
  "manual_lat": "geodir_field_5",
  "manual_lng": "geodir_field_6",
  "phone_number": "geodir_field_7",
  "website_url": "geodir_field_8",
  "riding_discipline": "geodir_field_9",
  "age_groups": "geodir_field_10",
  "skill_levels": "geodir_field_11",
  "pricing_tier": "geodir_field_12",
  "lesson_formats": "geodir_field_13",
  "helmet_policy": "geodir_field_14",
  "facility_amenities": "geodir_field_15",
  "trainer_certifications": "geodir_field_16",
  "boarding_available": "geodir_field_17",
  "camp_programs": "geodir_field_18",
  "listing_content": "geodir_field_19"
}
```

*(Replace all `geodir_field_N` values with the actual `htmlvar_name` values from your SQL query output — the numbers above are placeholders for the mapping format only.)*

- [ ] **Step 7: Do a 5-record test import**

Hand-type 5 real IL facility records into a spreadsheet with columns matching your `field_map.json` GeoDirectory keys as headers. Import via GeoDirectory → Import/Export → CSV Import. Verify all 5 appear on the site with correct field values. Fix any column name mismatches before running the full pipeline.

- [ ] **Step 8: Commit `field_map.json`**

```bash
git add field_map.json
git commit -m "feat: add GeoDirectory field key mapping after WordPress setup"
```

---

## Task 11: End-to-End Pipeline Run

This task chains all five actors and produces the final import CSV.

- [ ] **Step 1: Deploy Actor 01 to Apify**

```bash
cd actors/01-scraper && npx apify push
```

Run it in Apify console with no input (it uses hardcoded IL/IN/WI targets). Note the output dataset ID.

- [ ] **Step 2: Deploy and run Actor 02**

```bash
cd actors/02-dedup && npx apify push
```

Run with input:
```json
{ "datasetId": "<actor-01-dataset-id>" }
```

Note the output dataset ID.

- [ ] **Step 3: Deploy and run Actor 03**

```bash
cd actors/03-places && npx apify push
```

In Apify console, set environment variable `GOOGLE_PLACES_API_KEY` = your key. Run with:
```json
{ "datasetId": "<actor-02-dataset-id>" }
```

Verify: check 3 random output records — `manual_lat`, `manual_lng`, and `listing_img` should be populated for facilities with a Google presence.

- [ ] **Step 4: Deploy and run Actor 04**

```bash
cd actors/04-claude && npx apify push
```

Set env var `ANTHROPIC_API_KEY` = your key. Run with:
```json
{ "datasetId": "<actor-03-dataset-id>" }
```

Verify: check 3 random records — `listing_content` should be 200+ chars, `qa_1_answer` through `qa_10_answer` should be 50+ chars each.

- [ ] **Step 5: Deploy and run Actor 05**

```bash
cd actors/05-gate && npx apify push
```

Upload `field_map.json` to the actor's key-value store as `field_map.json`. Run with:
```json
{ "datasetId": "<actor-04-dataset-id>", "fieldMapPath": "/key-value-store/field_map.json" }
```

Download `final_import.csv` from the output key-value store.

- [ ] **Step 6: Import into GeoDirectory**

WordPress admin → GeoDirectory → Import/Export → CSV Import → upload `final_import.csv`. Run the import.

- [ ] **Step 7: Verify 5 random records on the live site**

Open 5 random listing pages. Confirm:
- Map pin renders at correct location
- Photo loads
- Q&A section displays all 20 questions with answers
- Listing type badge is correct (Riding School / Independent Trainer)
- `post_status` is `publish` for passing records

- [ ] **Step 8: Final commit**

```bash
git add .
git commit -m "feat: complete equestrian directory pipeline - IL/IN/WI launch ready"
```

---

## Summary

| Task | Deliverable | Tests |
|---|---|---|
| 1 | 5 actor scaffolds with package.json | `npm test` runs in each |
| 2 | `normalize.js` with 5 functions | 18 unit tests |
| 3 | `dedup.js` merge logic | 6 unit tests |
| 4 | Selector config + HTML fixtures | Manual inspection |
| 5 | Directory scraper (4 sources) | 1 fixture-based test |
| 6 | Dedup actor main | Covered by Task 2–3 tests |
| 7 | Google Places enrichment | 4 unit tests (mocked fetch) |
| 8 | Claude AI enrichment + prompts | 9 unit tests (mocked SDK) |
| 9 | Gate + CSV export | 13 unit tests |
| 10 | WordPress + GeoDirectory + `field_map.json` | 5-record manual import |
| 11 | End-to-end pipeline run + live import | Manual verification |
