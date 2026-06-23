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

const QA_RULES = Array.from({ length: 20 }, (_, i) => ({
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
