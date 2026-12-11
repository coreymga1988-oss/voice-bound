/**
 * Phase 0 Payload-First Security Test Specification (Dirty Dozen).
 * Verified against firestore.rules constraints and intended for @firebase/rules-unit-testing.
 */
export interface SecurityTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Shadow field injection on public_profiles create',
    collectionPath: 'public_profiles/userA',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      uid: 'userA',
      displayName: 'Test VA',
      role: 'user',
      isAvailable: true,
      isSuperAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Self-assigned admin role on user_private create',
    collectionPath: 'user_private/userA',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      uid: 'userA',
      email: 'a@example.com',
      role: 'admin',
      ageVerified: false,
      banned: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email spoofing bootstrapped admin',
    collectionPath: 'announcements/ann1',
    operation: 'create',
    auth: { uid: 'attacker', email: 'coreym.ga1988@gmail.com', email_verified: false },
    payload: {
      title: 'Fake Announcement',
      authorUid: 'attacker',
      authorName: 'Attacker',
      published: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Cross-user PII read on user_private',
    collectionPath: 'user_private/userA',
    operation: 'get',
    auth: { uid: 'userB', email: 'b@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Oversized document ID poisoning (>128 chars)',
    collectionPath: `projects/${'x'.repeat(200)}`,
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      title: 'Oversized ID Project',
      description: 'Test',
      projectType: 'animation',
      paymentType: 'paid',
      status: 'open',
      ownerUid: 'userA',
      ownerName: 'User A',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Oversized chat message string (>3000 chars)',
    collectionPath: 'studio_chat/msg1',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      content: 'a'.repeat(5000),
      authorUid: 'userA',
      authorName: 'User A',
      edited: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Identity spoofing in studio_chat authorUid',
    collectionPath: 'studio_chat/msg2',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      content: 'Impersonation attempt',
      authorUid: 'userB',
      authorName: 'User B',
      edited: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Orphaned role created under nonexistent project',
    collectionPath: 'projects/missing_project_id/roles/role1',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      projectId: 'missing_project_id',
      name: 'Hero',
      roleType: 'voice_actor',
      status: 'open',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Unscoped blanket list query on auditions by third party',
    collectionPath: 'auditions',
    operation: 'list',
    auth: { uid: 'userC', email: 'c@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Direct message read by non-participant userC',
    collectionPath: 'direct_messages/dm1',
    operation: 'get',
    auth: { uid: 'userC', email: 'c@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Arbitrary jump on project submissionsCount counter',
    collectionPath: 'projects/proj1',
    operation: 'update',
    auth: { uid: 'userB', email: 'b@example.com', email_verified: true },
    payload: {
      submissionsCount: 999,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Forged historical timestamp on studio_chat create',
    collectionPath: 'studio_chat/msg3',
    operation: 'create',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      content: 'Backdated message',
      authorUid: 'userA',
      authorName: 'User A',
      edited: false,
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
];
