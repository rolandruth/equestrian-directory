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
