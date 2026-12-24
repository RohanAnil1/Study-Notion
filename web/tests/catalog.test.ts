import { expect, test } from 'vitest';

process.env.LOCAL_DB = 'memory://';
const { getDb } = await import('../lib/db/index.ts');
const { course, enrollment, lecture, progress, user, video } = await import('../lib/db/schema.ts');
const { deleteCourse, deleteLearner, getCoursePage, leaveCourse, saveReview, searchCourses, updateCourse, usedCategories } = await import('../lib/catalog.ts');

const db = await getDb();
const people = await db.insert(user).values(['Ada', 'Ben', 'Cy'].map((name) => ({ name, email: `${name}@x.test` }))).returning();
const [ada, ben, cy] = people.map((p) => p.id) as [string, string, string];
await db.insert(video).values([{ id: 'v1', seconds: 600 }, { id: 'v2', seconds: 60 }]);
const [open, hidden] = await db.insert(course).values([
  { ownerId: ada, title: 'Python 100%', isPublished: true, category: 'Programming' }, { ownerId: ada, title: 'Secret', isPublished: false },
]).returning();
const lectures = await db.insert(lecture).values([
  { courseId: open!.id, videoId: 'v1', number: 1, title: 'Generators' }, { courseId: open!.id, videoId: 'v2', number: 2, title: 'Decorators' }, { courseId: hidden!.id, videoId: 'v1', number: 1, title: 'Hidden' },
]).returning();
await db.insert(enrollment).values([{ userId: ada, courseId: open!.id }, { userId: ada, courseId: hidden!.id }]);

test('a private course is only visible to its owner', async () => {
  expect(await getCoursePage(ben, hidden!.id)).toBeNull();
  expect(await getCoursePage(ada, hidden!.id)).toMatchObject({ mine: true, enrolled: true });
  expect(await getCoursePage(ben, open!.id)).toMatchObject({ mine: false, enrolled: false, ownerName: 'Ada' });
});

test('search covers titles and lectures, and treats % as a plain character', async () => {
  const titles = async (q: string, category = '') => (await searchCourses(ben, { q, category })).map((c) => c.title);
  expect(await titles('')).toEqual(['Python 100%']);
  expect(await titles('decor')).toEqual(['Python 100%']);
  expect(await titles('100%')).toEqual(['Python 100%']);
  expect(await titles('1%0')).toEqual([]);
  expect(await titles('secret')).toEqual([]);
  expect(await titles('', 'Music')).toEqual([]);
  expect(await searchCourses(ada)).toEqual([]); // already on it
  expect(await usedCategories()).toEqual(['Programming']);
});

test('reviews come from learners who have watched something', async () => {
  expect(await saveReview(ben, open!.id, 5, 'x')).toBe(false);
  await db.insert(enrollment).values({ userId: ben, courseId: open!.id });
  expect(await saveReview(ben, open!.id, 5, 'x')).toBe(false);
  await db.insert(progress).values({ userId: ben, lectureId: lectures[0]!.id, finishedAt: new Date() });
  expect(await saveReview(ben, open!.id, 5, 'Clear')).toBe(true);
  expect(await saveReview(ben, open!.id, 4, 'Clear enough')).toBe(true);
  expect(await saveReview(ada, open!.id, 5, 'my own')).toBe(false);
  expect((await getCoursePage(cy, open!.id))!.reviews).toMatchObject([{ name: 'Ben', rating: 4, body: 'Clear enough' }]);
  expect((await searchCourses(cy))[0]).toMatchObject({ rating: 4, reviews: 1 });
});

test('only the owner can change a course, and not delete it from under others', async () => {
  const values = { title: 'New', description: '', category: null, isPublished: true };
  expect(await updateCourse(ben, open!.id, values)).toBe(false);
  expect(await deleteCourse(ben, open!.id)).toBe('not-yours');
  expect(await deleteCourse(ada, open!.id)).toBe('in-use');
  await leaveCourse(ben, open!.id);
  expect(await updateCourse(ada, open!.id, values)).toBe(true);
  expect(await deleteCourse(ada, open!.id)).toBe('deleted');
  expect(await getCoursePage(ada, open!.id)).toBeNull();
});

test('when someone leaves, courses others are studying stay without their name', async () => {
  const [shared, own] = await db.insert(course).values([{ ownerId: cy, title: 'Shared', isPublished: true }, { ownerId: cy, title: 'Only mine' }]).returning();
  await db.insert(enrollment).values([{ userId: cy, courseId: shared!.id }, { userId: cy, courseId: own!.id }, { userId: ben, courseId: shared!.id }]);
  await deleteLearner(cy);
  expect(await getCoursePage(ben, shared!.id)).toMatchObject({ title: 'Shared', ownerName: null, mine: false, enrolled: true, learners: 1 });
  expect((await db.select().from(course)).map((c) => c.title)).not.toContain('Only mine');
  expect((await searchCourses(ada)).find((c) => c.title === 'Shared')).toMatchObject({ ownerName: null });
});
