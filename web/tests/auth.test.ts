import { expect, test, vi } from 'vitest';
import { TEST_PASSWORD, TEST_USERS } from '../lib/test-users.ts';

// A production server, backed by an in-memory database that contains a test account
vi.stubEnv('LOCAL_DB', 'memory://');
const { getDb } = await import('../lib/db/index.ts');
const db = await getDb();
const { account, user } = await import('../lib/db/schema.ts');
const { hashPassword } = await import('better-auth/crypto');

const signIn = async () => {
  vi.resetModules();
  const { getAuth, testSignIn } = await import('../lib/auth.ts');
  const response = await (await getAuth()).handler(
    new Request('http://localhost:3000/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
      body: JSON.stringify({ email: TEST_USERS[0].email, password: TEST_PASSWORD }),
    }),
  );
  return { testSignIn, status: response.status, cookie: response.headers.get('set-cookie') };
};

test('test accounts work in development and never in production', async () => {
  const [made] = await db.insert(user).values({ name: 'You', email: TEST_USERS[0].email }).returning();
  await db.insert(account).values({
    userId: made!.id, accountId: made!.id, providerId: 'credential', password: await hashPassword(TEST_PASSWORD),
  });

  vi.stubEnv('NODE_ENV', 'development');
  const local = await signIn();
  expect(local).toMatchObject({ testSignIn: true, status: 200 });
  expect(local.cookie).toContain('session_token');

  vi.stubEnv('NODE_ENV', 'production');
  await expect(signIn()).rejects.toThrow('BETTER_AUTH_SECRET is not set');
  vi.stubEnv('BETTER_AUTH_SECRET', 'a-long-random-value-used-only-in-this-test');
  const live = await signIn();
  expect(live.testSignIn).toBe(false);
  expect(live.status).toBeGreaterThanOrEqual(400);
  expect(live.cookie).toBeNull();
});
