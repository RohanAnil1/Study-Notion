import { expect, test } from 'vitest';

process.env.LOCAL_DB = 'memory://';
const { getDb } = await import('../lib/db/index.ts');
const { siteUsage, user } = await import('../lib/db/schema.ts');
const { LIMITS, spend, usedToday, utcDay } = await import('../lib/ai/usage.ts');
const db = await getDb();
const people = await db.insert(user).values([{ name: 'A', email: 'a@x.test' }, { name: 'B', email: 'b@x.test' }]).returning();
const [ada, ben] = people.map((p) => p.id) as [string, string];

test('stops at the learner’s limit without affecting anyone else', async () => {
  const results = [];
  for (let i = 0; i < LIMITS.tutor.learner + 2; i++) results.push(await spend(ada, 'tutor'));
  expect(results.filter((r) => r === 'ok')).toHaveLength(LIMITS.tutor.learner);
  expect(results.at(-1)).toBe('learner');
  expect(await usedToday(ada)).toEqual({ tutor: LIMITS.tutor.learner });
  expect(await spend(ben, 'tutor')).toBe('ok');
  expect(await spend(ada, 'speech')).toBe('ok');
});

test('stops at the site’s limit and does not charge the learner for it', async () => {
  await db.insert(siteUsage).values({ day: utcDay(), kind: 'practice', count: LIMITS.practice.site });
  expect(await spend(ben, 'practice')).toBe('site');
  expect((await usedToday(ben)).practice).toBeUndefined();
});
