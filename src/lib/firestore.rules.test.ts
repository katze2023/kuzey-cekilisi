import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesContent = fs.readFileSync(rulesPath, 'utf8');

test('firestore.rules covers all application collections including both inviteCodes and drawInvites', () => {
  assert.match(rulesContent, /rules_version\s*=\s*'2';/);

  const expectedMatches = [
    'match /usernames/{usernameLower}',
    'match /users/{uid}',
    'match /inviteCodes/{code}',
    'match /drawInvites/{code}',
    'match /draws/{drawId}',
    'match /participants/{userId}',
    'match /assignments/{giverId}',
    'match /trees/{ownerUid}',
    'match /ornaments/{letterId}',
    'match /letterSecrets/{letterId}',
  ];
  for (const m of expectedMatches) {
    assert.ok(rulesContent.includes(m), `Missing match block: ${m}`);
  }
});

test('User & Username registration rules enforce lowercase ^[a-z0-9._-]{3,20}$, owner UID, no email on usernames, and prevent directory list enumeration', () => {
  assert.match(rulesContent, /usernameLower\.matches\('\^\[a-z0-9\._-\]\{3,20\}\$'\)/);
  assert.match(
    rulesContent,
    /request\.resource\.data\.keys\(\)\.hasOnly\(\['uid', 'username', 'displayName', 'createdAt'\]\)/,
  );
  assert.match(rulesContent, /request\.resource\.data\.uid == request\.auth\.uid/);
  assert.match(rulesContent, /match \/usernames\/\{usernameLower\}[\s\S]*?allow get: if isSignedIn\(\);/);
  assert.match(rulesContent, /match \/usernames\/\{usernameLower\}[\s\S]*?allow list: if false;/);
  assert.match(rulesContent, /match \/users\/\{uid\}[\s\S]*?allow get: if isSignedIn\(\) && request\.auth\.uid == uid;/);
  assert.match(rulesContent, /match \/users\/\{uid\}[\s\S]*?allow list: if false;/);
});

test('Draw room rules enforce creatorId, participantIds == [uid] on create, isSelfJoiningOrLeaving, isValidCreatorUpdate, and open-only deletion', () => {
  assert.match(rulesContent, /drawData\.creatorId == request\.auth\.uid/);
  assert.match(rulesContent, /request\.auth\.uid in drawData\.participantIds/);
  assert.match(rulesContent, /request\.resource\.data\.participantIds == \[request\.auth\.uid\]/);
  assert.match(
    rulesContent,
    /request\.resource\.data\.diff\(resource\.data\)\.affectedKeys\(\)\.hasOnly\(\['participantIds', 'updatedAt'\]\)/,
  );
  assert.match(
    rulesContent,
    /allow delete: if isVerified\(\)\s*&& resource\.data\.creatorId == request\.auth\.uid\s*&& resource\.data\.status == 'open';/,
  );
});

test('Blind assignment rules enforce recipient-only read (giverId == request.auth.uid), list: false, and self-draw prevention', () => {
  assert.match(
    rulesContent,
    /match \/assignments\/\{giverId\}[\s\S]*?allow get: if isVerified\(\) && request\.auth\.uid == giverId;/,
  );
  assert.match(rulesContent, /match \/assignments\/\{giverId\}[\s\S]*?allow list: if false;/);
  assert.match(rulesContent, /request\.resource\.data\.receiverId != giverId/);
  assert.match(rulesContent, /giverId in drawAfter\(drawId\)\.participantIds/);
  assert.match(rulesContent, /request\.resource\.data\.receiverId in drawAfter\(drawId\)\.participantIds/);
});

test('Personal Tree Ornaments & Time-Locked LetterSecrets enforce 2-field ornament schema, visitor-only atomic batch, sender edit window until 19:00, and 2026-12-31T20:00:00+03:00 request.time lock', () => {
  assert.match(rulesContent, /request\.resource\.data\.keys\(\)\.hasOnly\(\['style', 'createdAt'\]\)/);
  assert.match(rulesContent, /request\.auth\.uid != ownerUid/);
  assert.match(
    rulesContent,
    /existsAfter\(\/databases\/\$\(database\)\/documents\/trees\/\$\(ownerUid\)\/letterSecrets\/\$\(letterId\)\)/,
  );
  assert.match(
    rulesContent,
    /existsAfter\(\/databases\/\$\(database\)\/documents\/trees\/\$\(ownerUid\)\/ornaments\/\$\(letterId\)\)/,
  );
  assert.match(
    rulesContent,
    /request\.time >= \(timestamp\.date\(2026, 12, 31\) \+ duration\.time\(17, 0, 0, 0\)\)/,
  );
  assert.match(
    rulesContent,
    /request\.auth\.uid == resource\.data\.senderId \|\|\s*\(request\.auth\.uid == ownerUid && isLetterUnlocked\(\)\)/,
  );
  // Gönderen, mektubunu yalnızca düzenleme penceresinde (31 Aralık 2026 19:00 TSİ öncesi) değiştirebilir/silebilir
  assert.match(
    rulesContent,
    /request\.time < \(timestamp\.date\(2026, 12, 31\) \+ duration\.time\(16, 0, 0, 0\)\)/,
  );
  assert.match(
    rulesContent,
    /match \/ornaments\/\{letterId\}[\s\S]*?allow update: if isVerified\(\)\s*&& isLetterEditable\(\)/,
  );
  assert.match(
    rulesContent,
    /match \/letterSecrets\/\{letterId\}[\s\S]*?allow update: if isVerified\(\)\s*&& request\.auth\.uid == resource\.data\.senderId\s*&& isLetterEditable\(\)/,
  );
  assert.match(
    rulesContent,
    /match \/letterSecrets\/\{letterId\}[\s\S]*?allow delete: if isVerified\(\)\s*&& request\.auth\.uid == resource\.data\.senderId\s*&& isLetterEditable\(\)/,
  );
});

test('Draw seal rules: private/seal is unreadable and assignments must match the seal', () => {
  assert.match(rulesContent, /match \/private\/\{docId\}[\s\S]*?allow read: if false;/);
  assert.match(rulesContent, /existsAfter\(\/databases\/\$\(database\)\/documents\/draws\/\$\(drawId\)\/private\/seal\)/);
  assert.match(rulesContent, /sealPairsAfter\(drawId\)\.get\(request\.resource\.data\.receiverId, ''\) == giverId/);
});
