/**
 * FolioPress Firestore Security Rules Verification Suite (Phase 0 TDD Specification)
 * Verifies the "Dirty Dozen" adversarial payloads against firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Project Read',
    operation: 'get',
    path: '/projects/proj_alpha',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-Tenant Project Read',
    operation: 'get',
    path: '/projects/proj_alpha',
    auth: { uid: 'user_b', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Owner Spoofing on Create',
    operation: 'create',
    path: '/projects/proj_spoof',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_b', title: 'Hijacked Calendar', year: 2027 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified Email Write',
    operation: 'create',
    path: '/projects/proj_unverified',
    auth: { uid: 'user_a', email_verified: false },
    payload: { ownerId: 'user_a', title: 'Unverified', year: 2027 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Ghost Field Injection',
    operation: 'create',
    path: '/projects/proj_ghost',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', title: 'Ghost', year: 2027, isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'ID Poisoning Attack',
    operation: 'create',
    path: '/projects/invalid$id!chars',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', title: 'Bad ID', year: 2027 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Timestamp Forgery',
    operation: 'create',
    path: '/projects/proj_time',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', title: 'Forged Time', createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Ownership Hijack on Update',
    operation: 'update',
    path: '/projects/proj_alpha',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_b' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Value Poisoning on Update',
    operation: 'update',
    path: '/projects/proj_alpha',
    auth: { uid: 'user_a', email_verified: true },
    payload: { title: 'A'.repeat(200) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Orphaned Month Write',
    operation: 'create',
    path: '/projects/nonexistent_proj/months/m0',
    auth: { uid: 'user_a', email_verified: true },
    payload: { projectId: 'nonexistent_proj', ownerId: 'user_a', monthIndex: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Cross-Project Month Spoofing',
    operation: 'create',
    path: '/projects/proj_alpha/months/m0',
    auth: { uid: 'user_a', email_verified: true },
    payload: { projectId: 'proj_other', ownerId: 'user_a', monthIndex: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Array Exhaustion Attack on Ornaments',
    operation: 'update',
    path: '/projects/proj_alpha/months/m0',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ornaments: Array.from({ length: 25 }, (_, i) => ({ id: `o${i}` })) },
    expected: 'PERMISSION_DENIED',
  },
];
