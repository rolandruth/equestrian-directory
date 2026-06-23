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
