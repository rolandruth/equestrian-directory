import Anthropic from '@anthropic-ai/sdk';
import { buildRidingSchoolPrompt } from './prompts/riding-school.js';
import { buildIndependentTrainerPrompt } from './prompts/independent-trainer.js';

const ALLOWED_AI_FIELDS = new Set([
  'listing_content',
  'speakable_what_you_find', 'speakable_listing_details', 'speakable_quick_facts',
  'quickfact_best_for', 'quickfact_primary_items', 'quickfact_fee_structure', 'quickfact_access',
  'age_groups', 'skill_levels', 'pricing_tier', 'lesson_formats', 'helmet_policy', 'camp_programs',
  ...Array.from({ length: 20 }, (_, i) => `qa_${i + 1}_question`),
  ...Array.from({ length: 20 }, (_, i) => `qa_${i + 1}_answer`),
]);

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
  } catch (primaryErr) {
    console.warn(`Primary model failed, falling back to ${FALLBACK_MODEL}: ${primaryErr.message}`);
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

  const safeAiFields = Object.fromEntries(
    Object.entries(parsed).filter(([k]) => ALLOWED_AI_FIELDS.has(k))
  );

  const sources = new Set([
    ...(record.enrichment_source || record.data_source || '').split('|').filter(Boolean),
    'claude',
  ]);

  return {
    ...record,
    ...safeAiFields,
    enrichment_source: [...sources].join('|'),
    enriched_at: new Date().toISOString(),
  };
}
