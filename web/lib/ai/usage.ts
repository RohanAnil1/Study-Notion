import { and, eq, sql } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import { siteUsage, usage, type AiKind } from '../db/schema.ts';

type Kind = typeof usage.$inferInsert.kind;

/**
 * How many requests one learner, and the whole site, may make in a day.
 * Groq's free plan allows 100 a day per model, so the site stops a little short of that.
 */
export const LIMITS: Record<AiKind, { learner: number; site: number }> = {
  tutor: { learner: 8, site: 90 },
  practice: { learner: 15, site: 90 }, // making a quiz, or marking one spoken answer
  speech: { learner: 20, site: 90 },
  import: { learner: 30, site: 400 },
};

/** Seconds of video read with the site's Gemini key. The free plan reads 8 hours of YouTube a day. */
const VIDEO = { learner: 2.5 * 3600, site: 7.5 * 3600 };

export const utcDay = (now = new Date()) => now.toISOString().slice(0, 10);

class OverLimit extends Error {
  readonly who: 'learner' | 'site';
  constructor(who: 'learner' | 'site') {
    super(who);
    this.who = who;
  }
}

type Spent = 'ok' | 'learner' | 'site';

/** Count one request made with the site's keys. Says who ran out if the request isn't allowed, and counts nothing then. */
export const spend = (userId: string, kind: AiKind): Promise<Spent> => count(userId, kind, 1, LIMITS[kind]);

/**
 * Count video about to be read with the site's key, for one learner or for the daily job.
 * A learner's first video of the day is allowed however long it is, or they could never have it read.
 */
export async function spendVideo(userId: string | null, seconds: number): Promise<Spent> {
  return seconds > VIDEO.site ? 'site' : count(userId, 'video-seconds', seconds, VIDEO);
}

async function count(userId: string | null, kind: Kind, amount: number, limit: { learner: number; site: number }): Promise<Spent> {
  const db = await getDb();
  const day = utcDay();
  try {
    await db.transaction(async (tx) => {
      const mine = !userId || await tx
        .insert(usage)
        .values({ userId, day, kind, count: amount })
        .onConflictDoUpdate({
          target: [usage.userId, usage.day, usage.kind],
          set: { count: sql`${usage.count} + ${amount}` },
          setWhere: sql`${usage.count} + ${amount} <= ${limit.learner}`,
        })
        .returning();
      if (mine !== true && !mine.length) throw new OverLimit('learner');
      const site = await tx
        .insert(siteUsage)
        .values({ day, kind, count: amount })
        .onConflictDoUpdate({
          target: [siteUsage.day, siteUsage.kind],
          set: { count: sql`${siteUsage.count} + ${amount}` },
          setWhere: sql`${siteUsage.count} + ${amount} <= ${limit.site}`,
        })
        .returning();
      if (!site.length) throw new OverLimit('site');
    });
    return 'ok';
  } catch (error) {
    if (error instanceof OverLimit) return error.who;
    throw error;
  }
}

/** Give a request back to the learner when the AI failed to answer. The site's count stays, because the request was made. */
export async function giveBack(userId: string, kind: AiKind): Promise<void> {
  const db = await getDb();
  await db
    .update(usage)
    .set({ count: sql`greatest(${usage.count} - 1, 0)` })
    .where(and(eq(usage.userId, userId), eq(usage.day, utcDay()), eq(usage.kind, kind)));
}

/** What the learner has used today, by kind. */
export async function usedToday(userId: string): Promise<Partial<Record<AiKind, number>>> {
  const db = await getDb();
  const rows = await db.query.usage.findMany({ where: (u, { and, eq }) => and(eq(u.userId, userId), eq(u.day, utcDay())) });
  return Object.fromEntries(rows.map((r) => [r.kind, r.count]));
}
