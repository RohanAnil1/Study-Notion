import { and, desc, eq } from 'drizzle-orm';
import type { Turn } from '../ai/models.ts';
import { getDb } from '../db/index.ts';
import { tutorMessage } from '../db/schema.ts';

export type Exchange = { id: number; question: string; answer: string };

/** The learner's latest questions about a lecture, oldest first. */
export async function getExchanges(userId: string, lectureId: number, limit = 20): Promise<Exchange[]> {
  const db = await getDb();
  const rows = await db
    .select({ id: tutorMessage.id, question: tutorMessage.question, answer: tutorMessage.answer })
    .from(tutorMessage)
    .where(and(eq(tutorMessage.userId, userId), eq(tutorMessage.lectureId, lectureId)))
    .orderBy(desc(tutorMessage.id))
    .limit(limit);
  return rows.reverse();
}

export async function saveExchange(userId: string, lectureId: number, question: string, answer: string): Promise<void> {
  const db = await getDb();
  await db.insert(tutorMessage).values({ userId, lectureId, question, answer });
}

export async function clearExchanges(userId: string, lectureId: number): Promise<void> {
  const db = await getDb();
  await db.delete(tutorMessage).where(and(eq(tutorMessage.userId, userId), eq(tutorMessage.lectureId, lectureId)));
}

/** Links to moments turned back into the plain times the tutor writes. */
export const withoutLinks = (answer: string) =>
  answer.replace(/\[([\d:]+)\]\(#t=\d+\)/g, '[$1]').replace(/\[lecture (\d+), ([\d:]+)\]\(\/lecture\/[^)]*\)/g, '[#$1 $2]');

/** Recent exchanges as the model sees them, kept short to leave room for the lecture. */
export const asTurns = (exchanges: Exchange[]): Turn[] =>
  exchanges.slice(-2).flatMap((e) => [
    { role: 'user' as const, content: e.question.slice(0, 500) },
    { role: 'assistant' as const, content: withoutLinks(e.answer).slice(0, 1200) },
  ]);
