// Dependency injection avoids ESM module mocking incompatibility with Jest.
// enrichWithClaude accepts an optional clientOverride — tests pass a mock directly.
import { jest } from '@jest/globals';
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

  test('falls back to Sonnet and returns enriched record when primary model throws', async () => {
    const mockClient = {
      messages: {
        create: jest.fn()
          .mockRejectedValueOnce(new Error('model_not_found'))
          .mockResolvedValueOnce({ content: [{ text: JSON.stringify(VALID_AI_OUTPUT) }] }),
      },
    };
    const result = await enrichWithClaude(record, 'FAKE_KEY', mockClient);
    expect(result.listing_content).toContain('<p>');
    expect(result.enrichment_source).toContain('claude');
    expect(result.enrichment_source).not.toContain('ai_failed');
    expect(mockClient.messages.create).toHaveBeenCalledTimes(2);
  });
});
