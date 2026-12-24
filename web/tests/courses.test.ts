import { beforeAll, expect, test } from 'vitest';

process.env.LOCAL_DB = 'memory://';
const { getDb } = await import('../lib/db/index.ts');
const { course, enrollment, lecture, progress, user, video } = await import('../lib/db/schema.ts');
const { getGuides, getLecture, getSuggestions, recordProgress, startCourse } = await import('../lib/courses.ts');

let ada: string, ben: string;
let published: number, secret: number;
let lectures: number[], secretLecture: number;

beforeAll(async () => {
  const db = await getDb();
  const users = await db.insert(user).values([{ name: 'Ada', email: 'a@x.test' }, { name: 'Ben', email: 'b@x.test' }]).returning();
  [ada, ben] = users.map((u) => u.id) as [string, string];
  await db.insert(video).values([{ id: 'v1', seconds: 60 }, { id: 'v2', seconds: 120 }]);
  const courses = await db.insert(course).values([
    { ownerId: ada, title: 'Python 🐍', isPublished: true },
    { ownerId: ada, title: 'Private' },
  ]).returning();
  [published, secret] = courses.map((c) => c.id) as [number, number];
  const rows = await db.insert(lecture).values([
    { courseId: published, videoId: 'v2', number: 2, title: 'Two' },
    { courseId: published, videoId: 'v1', number: 1, title: 'One 📞' },
    { courseId: secret, videoId: 'v1', number: 1, title: 'Hidden' },
  ]).returning();
  lectures = [rows[1]!.id, rows[0]!.id];
  secretLecture = rows[2]!.id;
});

test('a new learner sees published courses only', async () => {
  expect(await getGuides(ben)).toEqual([]);
  const suggestions = await getSuggestions(ben);
  expect(suggestions.map((s) => s.title)).toEqual(['Python']);
  expect(suggestions[0]!.items.map((i) => [i.number, i.title, i.seconds])).toEqual([[1, 'One', 60], [2, 'Two', 120]]);
});

test("another learner's private course stays private", async () => {
  expect(await startCourse(ben, secret)).toBe(false);
  expect(await startCourse(ben, 999_999)).toBe(false);
  expect(await getLecture(ben, secretLecture)).toBeNull();
  expect(await recordProgress(ben, secretLecture, true)).toBe(false);
  expect(await (await getDb()).select().from(enrollment)).toEqual([]);
  expect(await (await getDb()).select().from(progress)).toEqual([]);
});

test('the owner can start a private course', async () => {
  expect(await startCourse(ada, secret)).toBe(true);
  expect((await getLecture(ada, secretLecture))?.title).toBe('Hidden');
});

test('a lecture opens only after its course is started', async () => {
  expect(await getLecture(ben, lectures[0]!)).toBeNull();
  expect(await startCourse(ben, published)).toBe(true);
  expect(await startCourse(ben, published)).toBe(true); // starting twice is harmless
  expect((await getLecture(ben, lectures[0]!))?.finishedAt).toBeNull();
  expect(await getSuggestions(ben)).toEqual([]);
});

test('finishing, undoing, and keeping learners apart', async () => {
  expect(await recordProgress(ben, lectures[0]!)).toBe(true);
  let [guide] = await getGuides(ben);
  expect(guide!.items.map((i) => i.watched)).toEqual([false, false]);
  expect(guide!.lastWatchedId).toBeNull();
  expect(guide!.lastStudiedAt).toBeInstanceOf(Date);

  await recordProgress(ben, lectures[1]!, true);
  await recordProgress(ben, lectures[1]!); // reopening does not undo it
  [guide] = await getGuides(ben);
  expect(guide!.items.map((i) => i.watched)).toEqual([false, true]);
  expect(guide!.lastWatchedId).toBe(lectures[1]);

  await startCourse(ada, published);
  const mine = (await getGuides(ada)).find((g) => g.id === published)!;
  expect(mine.items.some((i) => i.watched)).toBe(false);

  await recordProgress(ben, lectures[1]!, false);
  [guide] = await getGuides(ben);
  expect(guide!.items.some((i) => i.watched)).toBe(false);
});
