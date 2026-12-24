import { and, asc, eq, inArray, isNull, or } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import { segment, transcript } from '../db/schema.ts';
import { Problem } from '../problem.ts';
import { parseTranscript } from './parse.ts';
import type { Segment } from './segments.ts';

export type Transcript = typeof transcript.$inferSelect;

/** The transcript this learner uses for a video: the shared one if it's ready, else their own, else whatever state the shared one is in. */
export async function findTranscript(userId: string, videoId: string): Promise<Transcript | null> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(transcript)
    .where(and(eq(transcript.videoId, videoId), or(isNull(transcript.userId), eq(transcript.userId, userId))));
  const shared = rows.find((r) => !r.userId);
  return (shared?.status === 'ready' ? shared : rows.find((r) => r.userId)) ?? shared ?? null;
}

export async function getSegments(transcriptId: number): Promise<Segment[]> {
  const db = await getDb();
  return db
    .select({ start: segment.start, text: segment.text })
    .from(segment)
    .where(eq(segment.transcriptId, transcriptId))
    .orderBy(asc(segment.start));
}

/** Replace a transcript's text and mark it ready. */
export async function fillTranscript(id: number, segments: Segment[]): Promise<void> {
  const unique = [...new Map(segments.map((s) => [s.start, s])).values()];
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.delete(segment).where(eq(segment.transcriptId, id));
    for (let i = 0; i < unique.length; i += 500)
      await tx.insert(segment).values(unique.slice(i, i + 500).map((s) => ({ transcriptId: id, ...s })));
    await tx.update(transcript).set({ status: 'ready', problem: null, updatedAt: new Date() }).where(eq(transcript.id, id));
  });
}

/** Save text the learner pasted or uploaded. Only they will see it. */
export async function addOwnTranscript(userId: string, videoId: string, text: string): Promise<void> {
  const segments = parseTranscript(text);
  if (!segments.length) throw new Problem('There are no times in that text. Copy the transcript with its times showing, or use an .srt or .vtt file.');
  const db = await getDb();
  await db.delete(transcript).where(and(eq(transcript.videoId, videoId), eq(transcript.userId, userId)));
  const [made] = await db.insert(transcript).values({ videoId, userId, status: 'working' }).returning();
  await fillTranscript(made!.id, segments);
}

/** Ask for videos to be read. Videos already asked for are left as they are. */
export async function wantTranscripts(videoIds: string[]): Promise<void> {
  if (!videoIds.length) return;
  const db = await getDb();
  await db.insert(transcript).values(videoIds.map((videoId) => ({ videoId }))).onConflictDoNothing();
}

/** Ready transcripts the learner may use, one per video. */
export async function readyTranscripts(userId: string, videoIds: string[]): Promise<Map<string, number>> {
  if (!videoIds.length) return new Map();
  const db = await getDb();
  const rows = await db
    .select({ id: transcript.id, videoId: transcript.videoId, userId: transcript.userId })
    .from(transcript)
    .where(and(inArray(transcript.videoId, videoIds), eq(transcript.status, 'ready'), or(isNull(transcript.userId), eq(transcript.userId, userId))));
  const chosen = new Map<string, number>();
  for (const row of rows) if (!row.userId || !chosen.has(row.videoId)) chosen.set(row.videoId, row.id);
  return chosen;
}
