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
