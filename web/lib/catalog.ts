import { and, asc, avg, count, desc, eq, ilike, inArray, ne, notInArray, or, sql } from 'drizzle-orm';
import { getDb } from './db/index.ts';
import { course, enrollment, lecture, progress, review, user, video } from './db/schema.ts';
import { tidyTitle, type Item } from './study.ts';

export const CATEGORIES = ['Programming Languages', 'Web Development', 'Maths', 'Science', 'Languages', 'Design', 'Music', 'Business', 'Exams', 'Other'];

export type Review = { userId: string; name: string; rating: number; body: string; createdAt: Date };

/** A course page. Null unless the learner is on the course, owns it, or it is published. */
export async function getCoursePage(userId: string, courseId: number) {
  const db = await getDb();
  const [found] = await db
    .select({ course, ownerName: user.name, enrolledAt: enrollment.enrolledAt })
    .from(course)
    .leftJoin(user, eq(user.id, course.ownerId))
    .leftJoin(enrollment, and(eq(enrollment.courseId, course.id), eq(enrollment.userId, userId)))
    .where(eq(course.id, courseId));
  if (!found) return null;
  const mine = found.course.ownerId === userId;
  const enrolled = found.enrolledAt !== null;
  if (!mine && !enrolled && !found.course.isPublished) return null;

  const [lectures, reviews, [others]] = await Promise.all([
    db
      .select({ id: lecture.id, number: lecture.number, title: lecture.title, seconds: video.seconds, finishedAt: progress.finishedAt })
      .from(lecture)
      .innerJoin(video, eq(video.id, lecture.videoId))
      .leftJoin(progress, and(eq(progress.lectureId, lecture.id), eq(progress.userId, userId)))
      .where(eq(lecture.courseId, courseId))
      .orderBy(asc(lecture.number)),
    db
      .select({ userId: review.userId, name: user.name, rating: review.rating, body: review.body, createdAt: review.createdAt })
      .from(review)
      .innerJoin(user, eq(user.id, review.userId))
      .where(eq(review.courseId, courseId))
      .orderBy(desc(review.createdAt))
      .limit(50),
    db.select({ n: count() }).from(enrollment).where(and(eq(enrollment.courseId, courseId), found.course.ownerId ? ne(enrollment.userId, found.course.ownerId) : undefined)),
  ]);
  const items: Item[] = lectures.map((l) => ({ id: l.id, number: l.number, title: tidyTitle(l.title), seconds: l.seconds, watched: enrolled && l.finishedAt !== null }));
  const finished = lectures.filter((l) => l.finishedAt).sort((a, b) => b.finishedAt!.getTime() - a.finishedAt!.getTime());
  return {
    ...found.course,
    title: tidyTitle(found.course.title),
    ownerName: found.ownerName,
    mine,
    enrolled,
    items,
    lastWatchedId: finished[0]?.id ?? null,
    lastFinishedAt: finished[0]?.finishedAt ?? null,
    reviews: reviews as Review[],
    /** Learners other than the owner. */
    learners: others!.n,
  };
}
export type CoursePage = NonNullable<Awaited<ReturnType<typeof getCoursePage>>>;

export type Listing = { id: number; title: string; ownerName: string | null; category: string | null; items: Item[]; rating: number | null; reviews: number };

/** Published courses the learner hasn't started, newest first. */
export async function searchCourses(userId: string, { q = '', category = '' }: { q?: string; category?: string } = {}): Promise<Listing[]> {
  const db = await getDb();
  const like = `%${q.trim().replace(/[\\%_]/g, '\\$&')}%`;
  const mine = db.select({ id: enrollment.courseId }).from(enrollment).where(eq(enrollment.userId, userId));
  const withLecture = db.select({ id: lecture.courseId }).from(lecture).where(ilike(lecture.title, like));
  const courses = await db
    .select({ id: course.id, title: course.title, category: course.category, ownerName: user.name, rating: avg(review.rating), reviews: count(review.userId) })
    .from(course)
    .leftJoin(user, eq(user.id, course.ownerId))
    .leftJoin(review, eq(review.courseId, course.id))
    .where(and(
      eq(course.isPublished, true),
      notInArray(course.id, mine),
      category ? eq(course.category, category) : undefined,
      q.trim() ? or(ilike(course.title, like), ilike(course.description, like), inArray(course.id, withLecture)) : undefined,
    ))
    .groupBy(course.id, user.name)
    .orderBy(desc(course.createdAt))
    .limit(24);
  if (!courses.length) return [];
  const lectures = await db
    .select({ id: lecture.id, courseId: lecture.courseId, number: lecture.number, title: lecture.title, seconds: video.seconds })
    .from(lecture)
    .innerJoin(video, eq(video.id, lecture.videoId))
    .where(inArray(lecture.courseId, courses.map((c) => c.id)))
    .orderBy(asc(lecture.number));
  return courses.map((c) => ({
    ...c,
    title: tidyTitle(c.title),
    rating: c.rating === null ? null : Number(c.rating),
    items: lectures.filter((l) => l.courseId === c.id).map((l) => ({ ...l, title: tidyTitle(l.title), watched: false })),
  }));
}

/** Categories that have a published course. */
export async function usedCategories(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.selectDistinct({ category: course.category }).from(course).where(and(eq(course.isPublished, true), sql`${course.category} is not null`)).orderBy(asc(course.category));
  return rows.map((r) => r.category!);
}

const owned = (userId: string, courseId: number) => and(eq(course.id, courseId), eq(course.ownerId, userId));

export async function updateCourse(userId: string, courseId: number, values: { title: string; description: string; category: string | null; isPublished: boolean }): Promise<boolean> {
  const db = await getDb();
  return (await db.update(course).set(values).where(owned(userId, courseId)).returning({ id: course.id })).length > 0;
}

/** Delete a course nobody else is on. Others' progress is never deleted by its owner. */
export async function deleteCourse(userId: string, courseId: number): Promise<'deleted' | 'in-use' | 'not-yours'> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [found] = await tx.select({ id: course.id }).from(course).where(owned(userId, courseId)).for('update');
    if (!found) return 'not-yours';
    const [others] = await tx.select({ n: count() }).from(enrollment).where(and(eq(enrollment.courseId, courseId), ne(enrollment.userId, userId)));
    if (others!.n) return 'in-use';
    await tx.delete(course).where(eq(course.id, courseId));
    return 'deleted';
  });
}

/**
 * Delete a learner and everything of theirs. Courses other learners are studying stay, without an owner,
 * so nobody loses their place because someone else left.
 */
export async function deleteLearner(userId: string): Promise<void> {
  const db = await getDb();
  await db.transaction(async (tx) => {
    const shared = tx.select({ id: enrollment.courseId }).from(enrollment).where(ne(enrollment.userId, userId));
    await tx.delete(course).where(and(eq(course.ownerId, userId), notInArray(course.id, shared)));
    await tx.delete(user).where(eq(user.id, userId));
  });
}

/** Take a course off the learner's list. Their progress is kept in case they come back. */
export async function leaveCourse(userId: string, courseId: number): Promise<void> {
  const db = await getDb();
  await db.delete(enrollment).where(and(eq(enrollment.userId, userId), eq(enrollment.courseId, courseId)));
}

/** A learner may review a published course that isn't theirs, once they have finished a lecture of it. */
export const mayReview = (page: Pick<CoursePage, 'mine' | 'enrolled' | 'isPublished' | 'items'>) =>
  page.isPublished && page.enrolled && !page.mine && page.items.some((i) => i.watched);

export async function saveReview(userId: string, courseId: number, rating: number, body: string): Promise<boolean> {
  const page = await getCoursePage(userId, courseId);
  if (!page || !mayReview(page)) return false;
  const db = await getDb();
  await db
    .insert(review)
    .values({ userId, courseId, rating, body })
    .onConflictDoUpdate({ target: [review.userId, review.courseId], set: { rating, body, createdAt: new Date() } });
  return true;
}
