import { and, asc, eq, isNull, or, sql } from 'drizzle-orm';
import { DefaultScheduler, Rating, State } from 'ts-fsrs';
import { getDb } from '../db/index.ts';
import { card, cardSchedule, enrollment, lecture, progress, topic, transcript } from '../db/schema.ts';
import { tidyTitle } from '../study.ts';

const NEW_PER_DAY = 10;
export const GRADES = ['again', 'hard', 'good', 'easy'] as const;
export type CardGrade = (typeof GRADES)[number];
const RATING = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy } as const;

// Whole days only: a card marked "again" is repeated within the same sitting by the page itself
const makeScheduler = () => DefaultScheduler({ version: 'FSRS-6', enableShortTerm: false, enableFuzz: false });
let scheduler: ReturnType<typeof makeScheduler> | undefined;
const getScheduler = () => (scheduler ??= makeScheduler());

type Schedule = typeof cardSchedule.$inferSelect;
type Fsrs = Awaited<ReturnType<typeof makeScheduler>>;

function toFsrs(fsrs: Fsrs, saved: Schedule | null, now: Date) {
  const blank = fsrs.newCard({ now });
  return saved
    ? {
        ...blank, state: State.Review, scheduleStatus: 'review' as const, stability: saved.stability, difficulty: saved.difficulty,
        dueAt: saved.due, lastReviewAt: saved.lastReview, reps: saved.reps, lapses: saved.lapses, scheduledDays: saved.scheduledDays,
      }
    : blank;
}

/** How likely the learner is to remember this card now, from 0 to 1. */
export async function recall(saved: Pick<Schedule, 'stability' | 'difficulty' | 'lastReview'>, now: Date): Promise<number> {
  const fsrs = await getScheduler();
  return fsrs.model.forgettingCurve(saved, Math.max(0, fsrs.chrono.difference(saved.lastReview, now)));
}

export type DueCard = {
  id: number;
  front: string;
  back: string;
  start: number;
  lectureId: number;
  lectureNumber: number;
  lectureTitle: string;
  isNew: boolean;
  /** Days until each grade would show the card again. */
  days: Record<CardGrade, number>;
};

/** Cards from lectures the learner has finished, with their schedule if they have seen the card before. */
async function cardsOfFinished(userId: string) {
  const db = await getDb();
  return db
    .selectDistinctOn([card.id], {
      card, schedule: cardSchedule, lectureId: lecture.id, lectureNumber: lecture.number, lectureTitle: lecture.title, finishedAt: progress.finishedAt,
    })
    .from(progress)
    .innerJoin(lecture, eq(lecture.id, progress.lectureId))
    .innerJoin(enrollment, and(eq(enrollment.courseId, lecture.courseId), eq(enrollment.userId, userId)))
    .innerJoin(transcript, and(eq(transcript.videoId, lecture.videoId), or(isNull(transcript.userId), eq(transcript.userId, userId))))
    .innerJoin(topic, eq(topic.transcriptId, transcript.id))
    .innerJoin(card, eq(card.topicId, topic.id))
    .leftJoin(cardSchedule, and(eq(cardSchedule.cardId, card.id), eq(cardSchedule.userId, userId)))
    .where(and(eq(progress.userId, userId), sql`${progress.finishedAt} is not null`))
    .orderBy(asc(card.id));
}

const dayIn = (timeZone: string, date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(date);

/** Today's cards: everything due by the end of the learner's day, longest overdue first, then a few new ones. */
export async function getDueCards(userId: string, timeZone: string, now = new Date()): Promise<DueCard[]> {
  const rows = await cardsOfFinished(userId);
  const today = dayIn(timeZone, now);
  const due = rows
    .filter((r) => r.schedule && dayIn(timeZone, r.schedule.due) <= today)
    .sort((a, b) => a.schedule!.due.getTime() - b.schedule!.due.getTime());
  const startedToday = rows.filter((r) => r.schedule && dayIn(timeZone, r.schedule.firstReview) === today).length;
  const fresh = rows
    .filter((r) => !r.schedule)
    .sort((a, b) => a.finishedAt!.getTime() - b.finishedAt!.getTime() || a.card.id - b.card.id)
    .slice(0, Math.max(0, NEW_PER_DAY - startedToday));

  const fsrs = await getScheduler();
  return [...due, ...fresh].map((r) => {
    const days = Object.fromEntries(
      [...fsrs.preview({ card: toFsrs(fsrs, r.schedule, now), now })].map((p) => [GRADES[p.grade - 1], Math.max(1, Math.round(p.card.scheduledDays))]),
    ) as Record<CardGrade, number>;
    return {
      id: r.card.id, front: r.card.front, back: r.card.back, start: r.card.start, isNew: !r.schedule, days,
      lectureId: r.lectureId, lectureNumber: r.lectureNumber, lectureTitle: tidyTitle(r.lectureTitle),
    };
  });
}

/** Save how well the learner remembered a card. Returns false if the card isn't theirs to review. */
export async function gradeCard(userId: string, cardId: number, grade: CardGrade, now = new Date()): Promise<boolean> {
  const row = (await cardsOfFinished(userId)).find((r) => r.card.id === cardId);
  if (!row) return false;
  const fsrs = await getScheduler();
  const { card: next } = fsrs.review({ card: toFsrs(fsrs, row.schedule, now), grade: RATING[grade], now });
  const values = {
    due: next.dueAt, stability: next.stability, difficulty: next.difficulty, scheduledDays: Math.round(next.scheduledDays),
    reps: next.reps, lapses: next.lapses, lastReview: now,
  };
  const db = await getDb();
  await db
    .insert(cardSchedule)
    .values({ userId, cardId, firstReview: now, ...values })
    .onConflictDoUpdate({ target: [cardSchedule.userId, cardSchedule.cardId], set: values });
  return true;
}
