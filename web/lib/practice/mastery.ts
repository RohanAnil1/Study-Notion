import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import { answer, card, cardSchedule, enrollment, lecture, progress, question, topic, transcript } from '../db/schema.ts';
import { tidyTitle } from '../study.ts';
import { recall } from './cards.ts';

/** How well something is known. 'none' means not practised yet, which is not the same as weak. */
export type Level = 'none' | 'weak' | 'fair' | 'strong';

/** One score from 0 to 1 out of several results. A few results alone can't make a topic look certain. */
export function combine(results: number[]): number | null {
  if (!results.length) return null;
  return (results.reduce((sum, r) => sum + r, 0) + 0.5) / (results.length + 1);
}

export function levelOf(score: number | null): Level {
  if (score === null) return 'none';
  return score < 0.55 ? 'weak' : score < 0.8 ? 'fair' : 'strong';
}

type QuestionRow = typeof question.$inferSelect & { lastScore: number | null; lastAt: Date | null };
export type TopicKnowledge = { id: number; name: string; start: number; lectureId: number; lectureNumber: number; score: number | null; level: Level; questions: QuestionRow[] };
export type LectureKnowledge = { score: number | null; level: Level; finished: boolean; topics: TopicKnowledge[] };

/** What the learner knows, lecture by lecture. Only covers lectures that have practice. */
export async function getKnowledge(userId: string, courseId?: number, now = new Date()): Promise<Map<number, LectureKnowledge & { title: string; number: number }>> {
  const db = await getDb();
  const topics = await db
    .select({
      id: topic.id, name: topic.name, start: topic.start, lectureId: lecture.id, lectureNumber: lecture.number, title: lecture.title, finishedAt: progress.finishedAt,
    })
    .from(enrollment)
    .innerJoin(lecture, eq(lecture.courseId, enrollment.courseId))
    .innerJoin(transcript, and(eq(transcript.videoId, lecture.videoId), or(isNull(transcript.userId), eq(transcript.userId, userId))))
    .innerJoin(topic, eq(topic.transcriptId, transcript.id))
    .leftJoin(progress, and(eq(progress.lectureId, lecture.id), eq(progress.userId, userId)))
    .where(and(eq(enrollment.userId, userId), courseId === undefined ? undefined : eq(enrollment.courseId, courseId)))
    .orderBy(asc(lecture.courseId), asc(lecture.number), asc(topic.start), asc(topic.id));
  if (!topics.length) return new Map();

  const ids = [...new Set(topics.map((t) => t.id))];
  const latest = db
    .selectDistinctOn([answer.questionId], { questionId: answer.questionId, score: answer.score, createdAt: answer.createdAt })
    .from(answer)
    .where(eq(answer.userId, userId))
    .orderBy(answer.questionId, sql`${answer.createdAt} desc`, sql`${answer.id} desc`)
    .as('latest');
  const [questions, schedules] = await Promise.all([
    db
      .select({ question, lastScore: latest.score, lastAt: latest.createdAt })
      .from(question)
      .leftJoin(latest, eq(latest.questionId, question.id))
      .where(inArray(question.topicId, ids))
      .orderBy(asc(question.start), asc(question.id)),
    db
      .select({ topicId: card.topicId, schedule: cardSchedule })
      .from(cardSchedule)
      .innerJoin(card, eq(card.id, cardSchedule.cardId))
      .where(and(eq(cardSchedule.userId, userId), inArray(card.topicId, ids))),
  ]);
  const remembered = await Promise.all(schedules.map(async (s) => ({ topicId: s.topicId, chance: await recall(s.schedule, now) })));

  const lectures = new Map<number, LectureKnowledge & { title: string; number: number; results: number[] }>();
  for (const t of topics) {
    const own = questions.filter((q) => q.question.topicId === t.id).map((q) => ({ ...q.question, lastScore: q.lastScore, lastAt: q.lastAt }));
    const results = [
      ...own.flatMap((q) => (q.lastScore === null ? [] : [q.lastScore])),
      ...remembered.filter((r) => r.topicId === t.id).map((r) => r.chance),
    ];
    const score = combine(results);
    const found = lectures.get(t.lectureId) ?? { score: null, level: 'none' as Level, finished: t.finishedAt !== null, topics: [], title: tidyTitle(t.title), number: t.lectureNumber, results: [] };
    found.topics.push({ id: t.id, name: t.name, start: t.start, lectureId: t.lectureId, lectureNumber: t.lectureNumber, score, level: levelOf(score), questions: own });
    found.results.push(...results);
    found.score = combine(found.results);
    found.level = levelOf(found.score);
    lectures.set(t.lectureId, found);
  }
  return lectures;
}
