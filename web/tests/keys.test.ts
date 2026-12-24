import { afterEach, expect, test, vi } from 'vitest';

process.env.LOCAL_DB = 'memory://';
const { getDb } = await import('../lib/db/index.ts');
const { user, userKey } = await import('../lib/db/schema.ts');
const { groqAccess, listKeys, ownKey, requestsLeft, saveKey, seal, unseal } = await import('../lib/ai/keys.ts');
const { LIMITS } = await import('../lib/ai/usage.ts');
const db = await getDb();
const people = await db.insert(user).values([{ name: 'A', email: 'a@x.test' }, { name: 'B', email: 'b@x.test' }]).returning();
const [ada, ben] = people.map((p) => p.id) as [string, string];
afterEach(() => vi.unstubAllEnvs());

test('a sealed key opens only for its own learner and provider', () => {
  const sealed = seal('gsk_secret_value', ada, 'groq');
  expect(sealed).not.toContain('secret');
  expect(seal('gsk_secret_value', ada, 'groq')).not.toBe(sealed);
  expect(unseal(sealed, ada, 'groq')).toBe('gsk_secret_value');
  expect(() => unseal(sealed, ben, 'groq')).toThrow();
  expect(() => unseal(sealed, ada, 'gemini')).toThrow();
  const changed = Buffer.from(sealed, 'base64');
  changed[changed.length - 1]! ^= 1;
  expect(() => unseal(changed.toString('base64'), ada, 'groq')).toThrow();
});

test('production refuses to run without an encryption secret', () => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('KEY_ENCRYPTION_SECRET', '');
  expect(() => seal('x', ada, 'groq')).toThrow('KEY_ENCRYPTION_SECRET');
});

test('the site key is limited, given back on failure, and replaced by an own key', async () => {
  vi.stubEnv('GROQ_API_KEY', '');
  await expect(groqAccess(ada, 'tutor')).rejects.toThrow('isn’t set up');

  vi.stubEnv('GROQ_API_KEY', 'site-key');
  const access = await groqAccess(ada, 'tutor');
  expect(access.apiKey).toBe('site-key');
  expect(await requestsLeft(ada, 'tutor')).toBe(LIMITS.tutor.learner - 1);
  await access.giveBack();
  expect(await requestsLeft(ada, 'tutor')).toBe(LIMITS.tutor.learner);
  for (let i = 0; i < LIMITS.tutor.learner; i++) await groqAccess(ada, 'tutor');
  await expect(groqAccess(ada, 'tutor')).rejects.toThrow('You’ve used today’s');

  await saveKey(ada, 'groq', 'gsk_her_own_key_1234');
  expect((await groqAccess(ada, 'tutor')).apiKey).toBe('gsk_her_own_key_1234');
  expect(await requestsLeft(ada, 'tutor')).toBeNull();
  expect(await listKeys(ada)).toEqual([{ provider: 'groq', lastFour: '1234' }]);
  expect(await ownKey(ben, 'groq')).toBeNull();
  expect(JSON.stringify(await db.select().from(userKey))).not.toContain('her_own');
});
