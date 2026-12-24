import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import { lecture, segment } from '../db/schema.ts';
import type { Segment } from '../transcripts/segments.ts';
import { getSegments, readyTranscripts } from '../transcripts/store.ts';
import type { Source } from './citations.ts';

const HERE = 9000; // characters of this lecture sent with a question; Groq's free plan takes about 8,000 tokens a minute
const ELSEWHERE = 3;

/** Matches any of the words, best first. A question rarely contains exactly the words that were spoken. */
const anyWord = (question: string) => sql`replace(plainto_tsquery('english', ${question})::text, '&', '|')::tsquery`;

export type Moment = { lectureId: number; number: number; title: string; start: number; text: string };

/** Where in a course something was said, best matches first. Uses no AI. */
export async function findMoments(userId: string, courseId: number, query: string, options: { limit: number; except?: number }): Promise<Moment[]> {
  const db = await getDb();
  const lectures = (await db.select().from(lecture).where(eq(lecture.courseId, courseId))).filter((l) => l.id !== options.except);
  const ready = await readyTranscripts(userId, lectures.map((l) => l.videoId));
  if (!ready.size) return [];
  const words = anyWord(query);
  const rows = await db
    .select({ transcriptId: segment.transcriptId, start: segment.start, text: segment.text })
    .from(segment)
    .where(and(inArray(segment.transcriptId, [...ready.values()]), sql`${segment.words} @@ ${words}`))
    .orderBy(desc(sql`ts_rank(${segment.words}, ${words})`), asc(segment.start))
    .limit(options.limit);
  return rows.flatMap((r) => {
    const l = lectures.find((x) => ready.get(x.videoId) === r.transcriptId);
    return l ? [{ lectureId: l.id, number: l.number, title: l.title, start: r.start, text: r.text }] : [];
  });
}

/** Pick the passages worth sending: what was just said, what matches the question, then what surrounds those. */
export function choosePassages(all: Segment[], matches: number[], time: number, budget: number): Segment[] {
  if (all.reduce((sum, s) => sum + s.text.length, 0) <= budget) return all;
  const now = all.findLastIndex((s) => s.start <= time);
  const matched = matches.map((start) => all.findIndex((s) => s.start === start)).filter((i) => i >= 0);
  const order = [
    ...[0, -1, -2, 1].map((d) => now + d),
    ...matched,
    ...matched.flatMap((i) => [i - 1, i + 1]),
    ...Array.from({ length: 12 }, (_, d) => now - 3 - d),
  ];
  const chosen = new Set<number>();
  let used = 0;
  for (const i of order) {
    const passage = all[i];
    if (!passage || chosen.has(i) || used + passage.text.length > budget) continue;
    chosen.add(i);
    used += passage.text.length;
  }
  return [...chosen].sort((a, b) => a - b).map((i) => all[i]!);
}

/** Everything the tutor is shown for one question. */
export async function gatherSources(options: {
  userId: string; lecture: { id: number; number: number; courseId: number }; transcriptId: number; question: string; time: number;
}): Promise<{ here: Source; others: Source[] }> {
  const { userId, lecture: current, transcriptId, question, time } = options;
  const db = await getDb();
  const words = anyWord(question);
  const [all, matches, elsewhere] = await Promise.all([
    getSegments(transcriptId),
    db
      .select({ start: segment.start })
      .from(segment)
      .where(and(eq(segment.transcriptId, transcriptId), sql`${segment.words} @@ ${words}`))
      .orderBy(desc(sql`ts_rank(${segment.words}, ${words})`))
      .limit(8),
    findMoments(userId, current.courseId, question, { limit: ELSEWHERE, except: current.id }),
  ]);
  const others = new Map<number, Source>();
  for (const m of elsewhere) {
    const source = others.get(m.lectureId) ?? { lectureId: m.lectureId, number: m.number, segments: [] };
    source.segments.push({ start: m.start, text: m.text.slice(0, 500) });
    source.segments.sort((a, b) => a.start - b.start);
    others.set(m.lectureId, source);
  }
  return {
    here: { lectureId: current.id, number: current.number, segments: choosePassages(all, matches.map((m) => m.start), time, HERE) },
    others: [...others.values()],
  };
}
