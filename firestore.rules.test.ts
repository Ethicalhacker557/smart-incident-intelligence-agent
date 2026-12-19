// Security Rules Verification Suite (for @firebase/rules-unit-testing)
// Matches the 12 adversarial payloads defined in security_spec.md.

export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated incident create', collection: 'incidents', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified email incident create', collection: 'incidents', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Owner spoofing on incident create', collection: 'incidents', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow ghost field on incident create', collection: 'incidents', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Oversized or invalid document ID', collection: 'incidents', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Client-forged timestamp on create', collection: 'incidents', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Unfiltered cross-tenant list query', collection: 'incidents', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Orphaned fixRecord referencing unowned incident', collection: 'fixRecords', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Immutable ownerId mutation on update', collection: 'incidents', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Unlisted shadow update on errorLog', collection: 'incidents', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Terminal archived incident mutation', collection: 'incidents', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Value poisoning on fixRecord outcome/notes', collection: 'fixRecords', expected: 'PERMISSION_DENIED' },
] as const;
