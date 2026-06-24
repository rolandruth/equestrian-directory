# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Equestrian directory website for horseback riding schools and trainers. WordPress + GeoDirectory frontend fed by a 5-actor Apify data pipeline. MVP targets IL, IN, WI (~2,000 listings).

## Actor Pipeline (actors/)

Five Node.js ESM actors run in sequence on Apify, each reading the previous actor's output dataset:

```
01-scraper → 02-dedup → 03-places → 04-claude → 05-gate
```

- **01-scraper**: Calls `compass/crawler-google-places` (Apify) with 18 IL/IN/WI search queries
- **02-dedup**: Deduplicates by website domain → phone → normalized address; merges fields
- **03-places**: Enriches via Google Places API (findplacefromtext + place/details)
- **04-claude**: Generates 44 AI fields per listing via Claude API (Haiku primary, Sonnet fallback)
- **05-gate**: Validates required fields, sets `post_status: publish/draft`, exports CSV

## Running Tests

Each actor has its own test suite. From the actor's directory:

```bash
npm test
```

All actors use Node.js ESM (`"type": "module"`). Jest requires `--experimental-vm-modules` (configured in each actor's package.json).

To run a single test file:
```bash
node --experimental-vm-modules node_modules/.bin/jest tests/normalize.test.js
```

## Key Design Decisions

- **Actors communicate via Apify datasets**: Each actor reads `input.datasetId` from its INPUT and uses `Actor.openDataset(id, { forceCloud: true })` — NOT `ApifyClient`.
- **`field_map` passed as JSON object in INPUT**: Actor 05 receives field mappings as `input.fieldMap` (a JSON object), not a file path. GeoDirectory's internal `htmlvar_name` keys are populated after WordPress setup.
- **`manual_lat` and `manual_lng` are separate scalar fields**: Never combined into a GPS object — GeoDirectory requires two separate fields.
- **`admin_location` format**: `"City, STATE"` — built in csv-export.js, not in the schema.
- **Dedup empty-string sentinel**: `!merged[key]` is intentionally correct — `''` means "not found" in this schema; `undefined` means "never seen".
- **Jest DI pattern**: `jest.mock()` doesn't work with ESM. Tests use dependency injection (`enrichWithClaude(record, apiKey, clientOverride = null)`).
- **Photo HEAD check in main.js**: Gate stays synchronous; `listing_img` is blanked before `runGate()` if the HEAD check fails.

## Known Issues / Warnings

- **⚠️ API key in photo URLs**: `listing_img` from Actor 03 embeds the Google Places API key in the URL. Before launch, restrict the key in Google Cloud Console to `saddleupguide.com/*` and the two required APIs (Places API + Maps Static API). See design spec Section 7 for full mitigation options.
- **I1**: Actor 05 exports both `publish` and `draft` records to the CSV. GeoDirectory's importer handles `post_status: draft` correctly — this is intentional.

## Design Docs

- Spec: `docs/superpowers/specs/2026-06-23-equestrian-directory-design.md`
- Plan: `docs/superpowers/plans/2026-06-23-equestrian-directory-pipeline.md`
- Progress ledger: `.superpowers/sdd/progress.md`
