import { and, asc, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { ownKey, siteKey } from '../ai/keys.ts';
import { spendVideo } from '../ai/usage.ts';
import { getGuides } from '../courses.ts';
import { getDb } from '../db/index.ts';
import { lecture, transcript, video } from '../db/schema.ts';
import { nextItem } from '../study.ts';
import { transcribeYouTube } from './gemini.ts';
import { longestGap } from './segments.ts';
import { fillTranscript, wantTranscripts } from './store.ts';

const MAX_ATTEMPTS = 3;
const AHEAD = 3; // lectures read before the learner gets to them
const STALE = sql`now() - interval '6 minutes'`; // longer than any request may run, so the job must have died

type Result = 'ready' | 'failed' | 'later' | 'skipped';

/** Claim a video so two requests never read it at once. */
async function claim(videoId: string) {
  const db = await getDb();
  const [row] = await db
    .update(transcript)
    .set({ status: 'working', attempts: sql`${transcript.attempts} + 1`, updatedAt: new Date() })
    .where(and(
      eq(transcript.videoId, videoId),
      isNull(transcript.userId),
      lt(transcript.attempts, MAX_ATTEMPTS),
      or(
        eq(transcript.status, 'waiting'),
        and(eq(transcript.status, 'failed'), lt(transcript.updatedAt, sql`now() - interval '1 minute'`)),
        and(eq(transcript.status, 'working'), lt(transcript.updatedAt, STALE)),
      ),
    ))
    .returning();
  return row ?? null;
}

/** Read one video with Gemini and save its text for everyone. Without a learner, it's the daily job asking. */
export async function transcribeVideo(videoId: string, userId: string | null = null, learnerKey: string | null = null): Promise<Result> {
  const db = await getDb();
  const [found] = await db.select().from(video).where(eq(video.id, videoId));
  const apiKey = learnerKey ?? siteKey('gemini');
  if (!found || !apiKey) return 'later';

  const job = await claim(videoId);
  if (!job) return 'skipped';
  const finish = (set: Partial<typeof transcript.$inferInsert>) =>
    db.update(transcript).set({ updatedAt: new Date(), ...set }).where(eq(transcript.id, job.id));
  const wait = () => finish({ status: 'waiting', attempts: job.attempts - 1 });

  if (!found.seconds) {
    await finish({ status: 'failed', attempts: MAX_ATTEMPTS, problem: 'This video has no fixed length.' });
    return 'failed';
  }
  if (!learnerKey && (await spendVideo(userId, found.seconds)) !== 'ok') {
    await wait();
    return 'later';
  }
  try {
    const { segments } = await transcribeYouTube({ videoId, seconds: found.seconds, apiKey, signal: AbortSignal.timeout(270_000) });
    if (!segments.length) {
      await finish({ status: 'failed', attempts: MAX_ATTEMPTS, problem: 'Nobody speaks in this video.' });
      return 'failed';
    }
    const gap = longestGap(segments, found.seconds);
    if (gap > 180) console.warn(`Transcript of ${videoId} has a silent stretch of ${gap}s.`);
    await fillTranscript(job.id, segments);
    return 'ready';
  } catch (error) {
    const status = Number((error as { status?: unknown })?.status ?? (error as { statusCode?: unknown })?.statusCode);
    console.error(`Reading ${videoId} failed (${status || 'no status'}): ${(error as Error).message?.slice(0, 200)}`);
    if (status === 429) {
      await wait();
      return 'later';
    }
    const refused = [400, 403, 404].includes(status);
    await finish({
      status: 'failed',
      ...(refused && { attempts: MAX_ATTEMPTS }),
      problem: refused ? 'Gemini can only read public videos, and couldn’t open this one.' : 'Reading the video didn’t work this time.',
    });
    return 'failed';
  }
}

async function readInTurn(videoIds: string[], userId: string, learnerKey: string | null) {
  const began = Date.now();
  await wantTranscripts(videoIds);
  for (const id of videoIds) {
    if (Date.now() - began > 100_000) return; // leave time for one long lecture before the request ends
    if ((await transcribeVideo(id, userId, learnerKey)) === 'later') return;
  }
}

/** Get the next few lectures ready, starting with the one the learner is on. Meant to run after the response is sent. */
export async function prepareAhead(userId: string, courseId: number, lectureId?: number): Promise<void> {
  try {
    const guide = (await getGuides(userId)).find((g) => g.id === courseId);
    if (!guide) return;
    const from = guide.items.find((i) => i.id === lectureId) ?? nextItem(guide.items, guide.lastWatchedId);
    if (!from) return;
    const soon = guide.items.slice(from.number - 1).filter((i) => i === from || !i.watched).slice(0, AHEAD);
    const db = await getDb();
    const rows = await db.select({ number: lecture.number, videoId: lecture.videoId }).from(lecture).where(eq(lecture.courseId, courseId)).orderBy(asc(lecture.number));
    const videoIds = soon.map((i) => rows.find((r) => r.number === i.number)!.videoId);
    await readInTurn([...new Set(videoIds)], userId, await ownKey(userId, 'gemini'));
  } catch (error) {
    console.error('Preparing lectures failed:', error); // the lecture itself still works without its text
  }
}

/** Work through videos still waiting. Run once a day by Vercel. */
export async function catchUp(): Promise<{ read: number }> {
  const db = await getDb();
  const waiting = await db
    .select({ videoId: transcript.videoId })
    .from(transcript)
    .where(and(isNull(transcript.userId), lt(transcript.attempts, MAX_ATTEMPTS), or(eq(transcript.status, 'waiting'), eq(transcript.status, 'failed'), eq(transcript.status, 'working'))))
    .orderBy(asc(transcript.createdAt))
    .limit(40);
  const began = Date.now();
  let read = 0;
  for (const { videoId } of waiting) {
    if (Date.now() - began > 100_000) break;
    const result = await transcribeVideo(videoId);
    if (result === 'later') break;
    if (result === 'ready') read++;
  }
  return { read };
}
