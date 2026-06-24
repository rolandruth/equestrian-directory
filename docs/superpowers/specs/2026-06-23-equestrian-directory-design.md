# Equestrian Directory — Design Spec
**Date:** 2026-06-23
**Scope:** IL, IN, WI launch (MVP → 2,000 listings)
**Status:** Approved

---

## 1. What This Is

A nationwide database-driven directory of horseback riding lessons, trainers, and riding schools. Each entity has its own rich, standalone listing page. Built on WordPress + GeoDirectory. Revenue model: claimed/featured listings (MVP), affiliate placements and lead generation (Phase 2).

**MVP definition:**
- 2,000 listings live and indexed
- All listings pass anti-thin-content gate before publishing
- Search, filter, and category pages work at launch
- Monetization fields exist in schema but ship empty until Phase 2

---

## 2. Technology Stack

| Layer | Choice |
|---|---|
| CMS | WordPress (PHP 8.1+, MySQL 8.0+) |
| Directory plugin | GeoDirectory (free core + Premium for custom fields + CSV import) |
| Pipeline runtime | Apify (cloud actors, Crawlee/Node.js) |
| Places enrichment | Google Places API (findplacefromtext + place/details) |
| AI enrichment | Claude API — `claude-haiku-4-5-20251001` primary, `claude-sonnet-4-6` fallback |
| Hosting | Any shared/managed WordPress host (SiteGround, Cloudways, WP Engine) |

---

## 3. Architecture Overview

The build follows a site-first approach: WordPress/GeoDirectory is configured and field keys extracted before the pipeline runs. This prevents import reformatting.

```
[Stage 0]  WordPress + GeoDirectory Setup
           → Install → configure custom fields → 5-record test import
           → Extract real DB field keys → save to field_map.json

[Stage 1]  Apify: Google Maps Scraper (compass/crawler-google-places)
           → 18 search queries targeting IL/IN/WI equestrian businesses
           → Output: raw_listings dataset (~200–400 records)

[Stage 2]  Apify: Deduplication
           → Normalize + deduplicate by phone, website, address
           → Output: deduped_listings.csv

[Stage 3]  Apify: Google Places Enrichment
           → findplacefromtext → place/details per record
           → Adds: place_id, coordinates, rating, reviews, photo URL
           → Output: places_enriched.csv

[Stage 4]  Apify: Claude AI Enrichment
           → One Claude API call per record → 44 AI fields generated
           → Output: ai_enriched.csv

[Stage 5]  Apify: Anti-Thin Gate + CSV Export
           → Validate required fields → set post_status
           → Map fields to GeoDirectory htmlvar_name keys
           → Output: final_import.csv

[Stage 6]  GeoDirectory Import (manual)
           → Upload final_import.csv in WordPress admin
           → Verify 5 random records
```

Each stage outputs a file consumed by the next. Stages 1–5 run as separate Apify actors chained via datasets.

---

## 4. Stage 0 — WordPress + GeoDirectory Setup

### WordPress
- Standard install on chosen host
- PHP 8.1+, MySQL 8.0+

### GeoDirectory Configuration
- Install GeoDirectory core + Premium add-on
- Default country: United States
- Enable state/city location hierarchy
- Custom Post Type: `gd_place` (display label: "Riding School / Trainer")

### Custom Fields (all 7 schema layers)
Created in GeoDirectory's Custom Fields manager. After creation, extract internal keys via SQL:

```sql
SELECT field_id, htmlvar_name, admin_title
FROM wp_geodir_custom_fields
WHERE post_type = 'gd_place'
ORDER BY field_id;
```

Save results as `field_map.json` in the project root — pipeline Stage 5 loads this file for CSV column headers. Format:

```json
{
  "listing_name": "geodir_field_1",
  "listing_type": "geodir_field_2",
  "street_address": "geodir_field_3",
  "manual_lat": "geodir_field_4",
  "manual_lng": "geodir_field_5",
  "riding_discipline": "geodir_field_8",
  "listing_content": "geodir_field_12"
}
```
(Actual keys will differ — this is the format, not the values. Values come from the SQL query output.)

### Taxonomies
- `gd_placecategory`: `riding-school`, `independent-trainer`
- Discipline tags: `dressage`, `hunter-jumper`, `western`, `eventing`, `trail`
- Audience tags: `beginner`, `kids`, `adults`, `all-ages`

### 5-Record Test Import
Hand-type 5 real IL listings and import via CSV. Verify field mapping is correct. Fix any key mismatches before running the pipeline.

---

## 5. Stage 1 — Apify Google Maps Scraper

**Actor:** `compass/crawler-google-places` (pre-built Apify actor, not a custom scraper)

**Implementation note:** The four equestrian directory websites originally scoped (LocalHorsebackRiding.com, HorseOps.com, HorseRidingClasses.com, OHorse.com) were evaluated and rejected — LocalHorsebackRiding.com returned 404s on state pages, HorseRidingClasses.com had an invalid TLS certificate, HorseOps.com's state filter was non-functional, and OHorse.com had no state-level results. The pivot to Google Maps Scraper produces higher-quality data (real coordinates, ratings, photos pre-attached) and simplifies the pipeline.

**Search queries (18 total):**
```
horseback riding lessons Illinois/Indiana/Wisconsin
equestrian center Illinois/Indiana/Wisconsin
riding school Illinois/Indiana/Wisconsin
horse trainer Illinois/Indiana/Wisconsin
dressage lessons Illinois
hunter jumper lessons Illinois
western riding lessons Illinois
```

**Actor settings:**
- `maxCrawledPlacesPerSearch`: 20
- Country: US
- Output: filtered to IL, IN, WI by state field

**Raw record schema (after normalize-gm.js):**
```json
{
  "source": "google_maps",
  "source_id": "gm-<apify_id>",
  "listing_name": "Willow Creek Equestrian Center",
  "street_address": "1234 Oak Lane",
  "city": "Naperville",
  "state": "IL",
  "zip_code": "60540",
  "phone_number": "(630) 555-0100",
  "website_url": "https://willowcreekeq.com",
  "listing_type": "Riding School",
  "riding_discipline": ["English", "Hunter/Jumper"],
  "manual_lat": 41.7508,
  "manual_lng": -88.1535,
  "google_rating": 4.7,
  "google_review_count": 83
}
```

**Output:** Apify dataset → consumed by Actor 02

---

## 6. Stage 2 — Deduplication

**Dedup keys applied in priority order:**

1. **Website domain** — strip `www.`, `http://`, trailing slashes → root domain match
2. **Phone number** — digits only (e.g., `6305550100`)
3. **Normalized address** — lowercase, abbreviate (`Street→St`, `Road→Rd`), match on number + street + city

**Merge logic:** On duplicate match, keep record with most fields populated. Merge non-overlapping fields from other records. Combine `data_source` values with pipe delimiter.

**Normalization applied:**
- `listing_type`: raw strings → `Riding School` or `Independent Trainer`
- `state`: full name → two-letter code (`Illinois` → `IL`)
- `riding_discipline`: normalize variants (`Hunt Seat` → `Hunter/Jumper`, `Hunt/Jump` → `Hunter/Jumper`)
- Phone: formatted version preserved for display; digits-only version used for dedup key only

**Expected record reduction:** 10–25% fewer records than raw input.

**Output:** `deduped_listings.csv`

---

## 7. Stage 3 — Google Places API Enrichment

**Two API calls per record:**

**Call 1 — findplacefromtext**
- Query: `"{listing_name} {city} {state}"`
- Returns: `place_id`
- No match: set `google_place_id = NOT_FOUND`, skip Call 2

**Call 2 — place/details**
- Fields requested: `name`, `formatted_address`, `formatted_phone_number`, `website`, `geometry`, `rating`, `user_ratings_total`, `reviews`, `photos`
- Reviews: top 3 by relevance, truncated to 300 chars each
- Photo: first `photo_reference` → static URL:
  ```
  https://maps.googleapis.com/maps/api/place/photo
    ?maxwidth=1200&photo_reference={ref}&key={API_KEY}
  ```

**Rate limit:** 10 requests/second (Apify request queue handles this)

**Cost estimate (IL/IN/WI run):**
- ~300 records × 2 calls = ~600 calls
- Places Search: ~$5 | Place Details: ~$5
- **Total: ~$10**

**Both Google APIs must be enabled separately in Google Cloud Console:**
- Places API
- Maps Static API (for photo URLs)

**⚠️ API key exposure warning:** The photo URL stored in `listing_img` embeds the Google Places API key as a query parameter (`?key=...`). When GeoDirectory renders this URL in `<img src="...">`, the key is visible in the page source. Mitigations before launch:
1. Restrict the key in Google Cloud Console to only the Places API and Maps Static API (reduces blast radius if exposed)
2. Add HTTP referrer restrictions to the API key: allow `saddleupguide.com/*` and `*.saddleupguide.com/*`
3. Optionally: download photo bytes during pipeline run and re-host on WordPress media library (removes key from HTML entirely, but adds pipeline complexity)

**Output:** `places_enriched.csv`

---

## 8. Stage 4 — Claude AI Enrichment

**Model:** `claude-haiku-4-5-20251001` (primary) / `claude-sonnet-4-6` (fallback on length failure)

**One API call per record generates AI content across 48 Layer 4 fields:**
- 28 fields are AI-generated (content, speakable, quickfact, all 20 answers, 6 AI-inferred domain fields)
- 20 fields are hardcoded question strings pre-loaded in the prompt template (not generated per record)


**Prompt inputs:**
```
listing_name, listing_type, city, state, riding_discipline,
facility_amenities, boarding_available, trainer_certifications,
google_rating, review_1_text, review_2_text, review_3_text
```

**Fields generated:**

*Layer 4a — Content (1 field)*
- `listing_content` — 200–400 word HTML description, `<p>` tags only, no bullets or markdown

*Layer 4b — Speakable (3 fields)*
- `speakable_what_you_find` — answers "What can I find at [listing]?"
- `speakable_listing_details` — answers "What is [listing] and who runs it?"
- `speakable_quick_facts` — answers "What are the key facts?" (must start with "Key facts:")

*Layer 4c — Quick Facts (4 fields)*
- `quickfact_best_for`, `quickfact_primary_items`, `quickfact_fee_structure`, `quickfact_access`

*Layer 4d — Q&A (40 fields)*
- `qa_1_question` through `qa_20_question` — hardcoded per listing type (not AI-generated)
- `qa_1_answer` through `qa_20_answer` — AI-generated per record

Q&A question sets are fixed in the prompt template, selected by `listing_type`:
- **Riding School:** Standard questions 1–10 + type-specific questions 11–20 (lesson formats, age requirements, helmet policy, instructor certifications, boarding, camps, cancellation policy, etc.)
- **Independent Trainer:** Standard questions 1–10 + type-specific questions 11–20 (background, travel policy, lesson horses, show coaching, young horse training, remote coaching, etc.)

*AI-inferred domain fields (from Layer 3)*
- `age_groups`, `skill_levels`, `pricing_tier`, `lesson_formats`, `helmet_policy`, `camp_programs`

**Response format:** JSON mode (structured output) — no markdown wrapping.

**Batching:** 10 records per chunk, 500ms delay between calls.

**Error handling:** Failed or malformed JSON response → flag `enrichment_source: ai_failed` → routed to draft in gate.

**Cost estimate (IL/IN/WI run):**
- ~300 records × ~3,500 tokens avg = ~1.05M tokens
- Haiku: $0.25/1M input + $1.25/1M output → **~$2.15 total**

**Output:** `ai_enriched.csv`

---

## 9. Stage 5 — Anti-Thin-Content Gate + CSV Export

### Gate Criteria (ALL must pass for `post_status: publish`)

| Field | Rule |
|---|---|
| `listing_name` | Present, non-empty |
| `street_address`, `city`, `state` | All three present |
| `manual_lat`, `manual_lng` | Both present |
| `listing_img` | Present + HTTP HEAD check resolves |
| `listing_content` | ≥ 200 characters |
| `qa_1_answer` – `qa_10_answer` | All present, each ≥ 50 characters |
| `listing_type` | Must be `Riding School` or `Independent Trainer` |

**Fail behavior:** Any failed check → `post_status: draft`. `gate_fail_reason` field records which check(s) failed.

**Expected pass rate:** 75–85% publish automatically. Common failures: missing photo (no Google presence), missing coordinates.

### Fixed field values at export

**Import control fields:**
```
post_status: publish / draft (gate result)
featured: 0
date: YYYY-MM-DD (pipeline run date)
```

**Monetization fields (ship empty):**
```
listing_tier: basic
advertiser_cta_url: (empty)
affiliate_hook_category: (empty)
email_optin_hook: (empty)
```

**Tracking fields (auto-populated):**
```
data_freshness: ISO timestamp
enriched_at: ISO timestamp
enrichment_source: pipe-delimited source list
```

### CSV Column Headers
Column headers = `htmlvar_name` values from `field_map.json` (extracted in Stage 0). Human-readable field names from the schema are NOT used as headers.

**Output:** `final_import.csv`

---

## 10. Stage 6 — GeoDirectory Import (Manual)

1. WordPress Admin → GeoDirectory → Import/Export → CSV Import
2. Upload `final_import.csv`
3. Map any remaining unmapped columns (GeoDirectory's import UI shows a column-matching screen)
4. Run import
5. Verify 5 random records in the frontend — confirm map pin renders, photo loads, Q&A displays

---

## 11. Directory Page Structure

### Auto-generated by GeoDirectory
- Individual listing: `/horseback-riding-lessons/naperville-il/willow-creek-equestrian/`
- City archive: `/horseback-riding-lessons/naperville-il/`
- State archive: `/horseback-riding-lessons/illinois/`

### Manually built page templates

| Page | Example URL | Source |
|---|---|---|
| State landing | `/horseback-riding-lessons-illinois/` | Static + GeoDirectory location widget |
| Discipline | `/dressage-trainers/` | GeoDirectory filtered by discipline tag |
| Discipline + State | `/dressage-trainers-illinois/` | GeoDirectory filtered by discipline + state |
| Audience | `/beginner-riding-lessons/` | GeoDirectory filtered by skill level tag |
| Audience + State | `/kids-riding-lessons-illinois/` | GeoDirectory filtered by audience + state |
| Homepage | `/` | Featured listings + state links + search |

### Title Tag Patterns
- **State:** `Horseback Riding Lessons in Illinois — [N]+ Schools & Trainers`
- **City:** `Horseback Riding Lessons in Naperville, IL — Find Local Trainers`
- **Discipline:** `Dressage Trainers in Illinois — Certified Instructors Near You`
- **Audience:** `Beginner Horseback Riding Lessons in Illinois — Beginner-Friendly Barns`

### Schema Markup
- GeoDirectory outputs `LocalBusiness` JSON-LD automatically
- Add `EducationalOrganization` + `SportsActivityLocation` types via WordPress filter on listing pages

### Listing Tiers (display)
- **Free (basic):** Standard card in archive
- **Featured ($29–99/mo):** `featured = 1`, pinned to top of archive, badge displayed — Phase 2
- **Premium ($149–299/mo):** Category sponsor slot, homepage placement — Phase 2

---

## 12. Field Schema Reference

### Layer 1 — Core Location & Contact (12 fields)
`listing_name`, `listing_type`, `listing_status`, `street_address`, `city`, `state`, `zip_code`, `county`, `manual_lat`, `manual_lng`, `phone_number`, `website_url`

### Layer 2 — Import Control (6 fields)
`post_status`, `featured`, `admin_category`, `admin_location`, `listing_img`, `date`

### Layer 3 — Domain-Specific (10 fields)
`riding_discipline`, `age_groups`, `skill_levels`, `pricing_tier`, `lesson_formats`, `helmet_policy`, `facility_amenities`, `trainer_certifications`, `boarding_available`, `camp_programs`

### Layer 4 — AI Enrichment (44 fields)
`listing_content`, `speakable_what_you_find`, `speakable_listing_details`, `speakable_quick_facts`, `quickfact_best_for`, `quickfact_primary_items`, `quickfact_fee_structure`, `quickfact_access`, `qa_1_question` – `qa_20_question`, `qa_1_answer` – `qa_20_answer`

### Layer 5 — Google Places (12 fields)
`google_place_id`, `google_rating`, `google_review_count`, `review_1_author`, `review_1_rating`, `review_1_text`, `review_2_author`, `review_2_rating`, `review_2_text`, `review_3_author`, `review_3_rating`, `review_3_text`

### Layer 6 — Data Freshness (5 fields)
`data_freshness`, `enriched_at`, `enrichment_source`, `data_source`, `source_id`

### Layer 7 — Monetization (4 fields, ship empty)
`listing_tier`, `advertiser_cta_url`, `affiliate_hook_category`, `email_optin_hook`

---

## 13. Cost Summary (IL/IN/WI Launch)

| Item | Estimated Cost |
|---|---|
| Apify actor runs | ~$5–15 |
| Google Places API | ~$10 |
| Claude API (Haiku) | ~$2–3 |
| GeoDirectory Premium | ~$99/yr |
| WordPress hosting | ~$20–50/mo |
| **Total launch cost** | **~$150–200 one-time + ~$30/mo hosting** |

---

## 14. Pipeline Warnings (From Brief)

- Enable Places API and Maps Static API **separately** in Google Cloud Console — enabling one does not activate the other
- Remove all "skip if already enriched" logic — always re-run from original source file
- Run anti-thin gate **after** AI enrichment — AI fields don't exist until enrichment completes
- Use two separate coordinate fields: `manual_lat` and `manual_lng` — a single combined GPS field breaks the map embed
- Test with 5 records before full import — pull actual field keys from the database, not from GeoDirectory's UI labels
