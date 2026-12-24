import { and, asc, desc, eq, inArray, notInArray, or, sql } from 'drizzle-orm';
import { getDb } from './db/index.ts';
import { course, enrollment, lecture, plan, progress, video } from './db/schema.ts';
import type { Plan } from './plan.ts';
import { tidyTitle, type Item } from './study.ts';

// Every function here takes the signed-in learner's id and only returns or changes what they may see.

/** A course as one learner sees it. */
export type Guide = {
  id: number;
  title: string;
  items: Item[];
  lastWatchedId: number | null;
  lastStudiedAt: Date | null;
  /** When the first and the latest lecture were finished. */
  finished: [Date, Date] | null;
  plan: Plan | null;
};

const lectureColumns = {
  id: lecture.id,
  courseId: lecture.courseId,
  number: lecture.number,
  title: lecture.title,
  seconds: video.seconds,
};

/** The learner's courses with all lectures, most recently studied first. */
export async function getGuides(userId: string): Promise<Guide[]> {
  const db = await getDb();
  const [courses, lectures] = await Promise.all([
    db
      .select({ id: course.id, title: course.title, lastStudiedAt: enrollment.lastStudiedAt, days: plan.days, minutes: plan.minutes })
      .from(enrollment)
      .innerJoin(course, eq(course.id, enrollment.courseId))
      .leftJoin(plan, and(eq(plan.courseId, course.id), eq(plan.userId, userId)))
      .where(eq(enrollment.userId, userId))
      .orderBy(sql`${enrollment.lastStudiedAt} desc nulls last`, desc(enrollment.enrolledAt), desc(course.id)),
    db
      .select({ ...lectureColumns, finishedAt: progress.finishedAt })
      .from(enrollment)
      .innerJoin(lecture, eq(lecture.courseId, enrollment.courseId))
      .innerJoin(video, eq(video.id, lecture.videoId))
      .leftJoin(progress, and(eq(progress.lectureId, lecture.id), eq(progress.userId, userId)))
      .where(eq(enrollment.userId, userId))
      .orderBy(asc(lecture.courseId), asc(lecture.number)),
  ]);

  return courses.map(({ days, minutes, ...c }) => {
    const own = lectures.filter((l) => l.courseId === c.id);
    const latest = own.reduce<(typeof own)[number] | null>(
      (last, l) => (l.finishedAt && (!last?.finishedAt || l.finishedAt >= last.finishedAt) ? l : last),
      null,
    );
    return {
      ...c,
      title: tidyTitle(c.title),
      plan: days && minutes ? { days, minutes } : null,
      lastWatchedId: latest?.id ?? null,
      finished: latest?.finishedAt ? [own.reduce((first, l) => (l.finishedAt && l.finishedAt < first ? l.finishedAt : first), latest.finishedAt), latest.finishedAt] : null,
      items: own.map((l) => ({
        id: l.id, number: l.number, title: tidyTitle(l.title), seconds: l.seconds, watched: l.finishedAt !== null,
      })),
    };
  });
}

export type Suggestion = { id: number; title: string; items: Item[] };

/** Published courses the learner has not started. */
export async function getSuggestions(userId: string, limit = 3): Promise<Suggestion[]> {
  const db = await getDb();
  const mine = db.select({ id: enrollment.courseId }).from(enrollment).where(eq(enrollment.userId, userId));
  const courses = await db
    .select({ id: course.id, title: course.title })
    .from(course)
    .where(and(eq(course.isPublished, true), notInArray(course.id, mine)))
    .orderBy(desc(course.createdAt))
    .limit(limit);
  if (!courses.length) return [];

  const lectures = await db
    .select(lectureColumns)
    .from(lecture)
    .innerJoin(video, eq(video.id, lecture.videoId))
    .where(inArray(lecture.courseId, courses.map((c) => c.id)))
    .orderBy(asc(lecture.number));
  return courses
    .map((c) => ({
      id: c.id,
      title: tidyTitle(c.title),
      items: lectures
        .filter((l) => l.courseId === c.id)
        .map((l) => ({ id: l.id, number: l.number, title: tidyTitle(l.title), seconds: l.seconds, watched: false })),
    }))
    .filter((c) => c.items.length > 0);
}

/** Start a course that is published, or that the learner owns. Returns false for any other. */
export async function startCourse(userId: string, courseId: number): Promise<boolean> {
  const db = await getDb();
  const [allowed] = await db
    .select({ id: course.id })
    .from(course)
    .where(and(eq(course.id, courseId), or(eq(course.isPublished, true), eq(course.ownerId, userId))));
  if (!allowed) return false;
  await db.insert(enrollment).values({ userId, courseId }).onConflictDoNothing();
  return true;
}

/** A lecture in one of the learner's courses, or null. */
export async function getLecture(userId: string, lectureId: number) {
  const db = await getDb();
  const [found] = await db
    .select({
      ...lectureColumns,
      videoId: lecture.videoId,
      description: lecture.description,
      courseTitle: course.title,
      finishedAt: progress.finishedAt,
      position: progress.position,
    })
    .from(lecture)
    .innerJoin(video, eq(video.id, lecture.videoId))
    .innerJoin(course, eq(course.id, lecture.courseId))
    .innerJoin(enrollment, and(eq(enrollment.courseId, lecture.courseId), eq(enrollment.userId, userId)))
    .leftJoin(progress, and(eq(progress.lectureId, lecture.id), eq(progress.userId, userId)))
    .where(eq(lecture.id, lectureId));
  if (!found) return null;
  return { ...found, title: tidyTitle(found.title), courseTitle: tidyTitle(found.courseTitle), position: found.position ?? 0 };
}

/** Record that the learner opened a lecture, and optionally that they finished it or undid that. */
export async function recordProgress(userId: string, lectureId: number, finished?: boolean): Promise<boolean> {
  const found = await getLecture(userId, lectureId);
  if (!found) return false;

  const db = await getDb();
  const now = new Date();
  const change = finished === undefined ? {} : { finishedAt: finished ? now : null };
  await db.transaction(async (tx) => {
    await tx
      .insert(progress)
      .values({ userId, lectureId, openedAt: now, ...change })
      .onConflictDoUpdate({ target: [progress.userId, progress.lectureId], set: { openedAt: now, ...change } });
    await tx
      .update(enrollment)
      .set({ lastStudiedAt: now })
      .where(and(eq(enrollment.userId, userId), eq(enrollment.courseId, found.courseId)));
  });
  return true;
}

/** Remember how far into a video the learner is. */
export async function savePosition(userId: string, lectureId: number, position: number): Promise<boolean> {
  if (!(await getLecture(userId, lectureId))) return false;
  const db = await getDb();
  await db
    .insert(progress)
    .values({ userId, lectureId, position })
    .onConflictDoUpdate({ target: [progress.userId, progress.lectureId], set: { position } });
  return true;
}

/** Save the days and minutes the learner plans to study one of their courses. */
export async function savePlan(userId: string, courseId: number, { days, minutes }: Plan): Promise<boolean> {
  const db = await getDb();
  const mine = await db.query.enrollment.findFirst({ where: and(eq(enrollment.userId, userId), eq(enrollment.courseId, courseId)) });
  if (!mine) return false;
  await db
    .insert(plan)
    .values({ userId, courseId, days, minutes })
    .onConflictDoUpdate({ target: [plan.userId, plan.courseId], set: { days, minutes } });
  return true;
}
