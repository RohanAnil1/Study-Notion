import { and, eq, isNull, or } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import { answer, enrollment, lecture, question, topic, transcript } from '../db/schema.ts';
import { getKnowledge, type TopicKnowledge } from './mastery.ts';

/** A question as the page sees it. The answer stays on the server until the learner has answered. */
export type QuizQuestion = { id: number; prompt: string; options: string[]; topic: string; lectureId: number; lectureNumber: number };

const HOUR = 3_600_000;

/** How much a question deserves to be asked now. Negative means leave it for another day. */
export function priority(topicScore: number | null, last: { score: number; at: Date } | null, now: Date): number {
  const weakness = 1 - (topicScore ?? 0.5);
  if (!last) return 2 + weakness * 2;
  const hours = (now.getTime() - last.at.getTime()) / HOUR;
  if (last.score < 0.6) return hours < 1 ? -1 : 3 + weakness * 2;
  return hours < 20 ? -1 : weakness * 2 + Math.min(hours / 24 / 14, 1);
}

const strip = (t: TopicKnowledge, q: TopicKnowledge['questions'][number]): QuizQuestion => ({
  id: q.id, prompt: q.prompt, options: q.options, topic: t.name, lectureId: t.lectureId, lectureNumber: t.lectureNumber,
});

/** A short set aimed at weak topics, from lectures the learner has finished or already practised. */
export async function pickPractice(userId: string, options: { courseId?: number; limit?: number; now?: Date } = {}): Promise<QuizQuestion[]> {
  const { courseId, limit = 10, now = new Date() } = options;
  const lectures = [...(await getKnowledge(userId, courseId, now)).values()].filter((l) => l.finished || l.score !== null);
  const ranked = lectures
    .flatMap((l) => l.topics)
    .flatMap((t) => t.questions
      .map((q) => ({ q: strip(t, q), topicId: t.id, value: priority(t.score, q.lastScore === null ? null : { score: q.lastScore, at: q.lastAt! }, now) }))
      .filter((x) => x.value >= 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 2)) // two at most from one topic, so a set stays varied
    .sort((a, b) => b.value - a.value);
  return [...new Map(ranked.map((x) => [x.q.id, x.q])).values()].slice(0, limit);
}

/** Every question of one lecture, in the order it teaches them. */
export async function getQuiz(userId: string, courseId: number, lectureId: number): Promise<QuizQuestion[]> {
  const found = (await getKnowledge(userId, courseId)).get(lectureId);
  return found?.topics.flatMap((t) => t.questions.map((q) => strip(t, q))) ?? [];
}

/** A question the learner may answer, or null. */
export async function findQuestion(userId: string, questionId: number) {
  const db = await getDb();
  const [found] = await db
    .select({ question, lectureId: lecture.id, transcriptId: transcript.id })
    .from(question)
    .innerJoin(topic, eq(topic.id, question.topicId))
    .innerJoin(transcript, and(eq(transcript.id, topic.transcriptId), or(isNull(transcript.userId), eq(transcript.userId, userId))))
    .innerJoin(lecture, eq(lecture.videoId, transcript.videoId))
    .innerJoin(enrollment, and(eq(enrollment.courseId, lecture.courseId), eq(enrollment.userId, userId)))
    .where(eq(question.id, questionId))
    .limit(1);
  return found ?? null;
}

export async function recordAnswer(userId: string, questionId: number, score: number, spoken = false): Promise<void> {
  const db = await getDb();
  await db.insert(answer).values({ userId, questionId, score, spoken });
}

export type Marked = { right: boolean; answer: number; explanation: string; start: number };

/** Mark a chosen option and remember the result. */
export async function markChoice(userId: string, questionId: number, choice: number): Promise<Marked | null> {
  const found = await findQuestion(userId, questionId);
  if (!found || !found.question.options[choice]) return null;
  const right = choice === found.question.answer;
  await recordAnswer(userId, questionId, right ? 1 : 0);
  return { right, answer: found.question.answer, explanation: found.question.explanation, start: found.question.start };
}
