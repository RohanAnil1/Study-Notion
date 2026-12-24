import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import { userKey, type AiKind } from '../db/schema.ts';
import { Problem } from '../problem.ts';
import { LIMITS, giveBack, spend, usedToday } from './usage.ts';

export type Provider = 'groq' | 'gemini';
const SITE_KEYS: Record<Provider, string> = { groq: 'GROQ_API_KEY', gemini: 'GEMINI_API_KEY' };

/** The learner has to wait, or add their own key. */
export class OutOfAllowance extends Problem {}

function encryptionKey(): Buffer {
  const secret = process.env.KEY_ENCRYPTION_SECRET;
  if (!secret && process.env.NODE_ENV === 'production') throw new Error('KEY_ENCRYPTION_SECRET is not set.');
  return Buffer.from(hkdfSync('sha256', secret || 'local-development-only', 'study-notion', 'learner-ai-keys', 32));
}

/** Encrypt a key for one learner and provider. It can't be moved to another learner's row and still open. */
export function seal(key: string, userId: string, provider: Provider): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv).setAAD(Buffer.from(`${userId}:${provider}`));
  const body = Buffer.concat([cipher.update(key, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

export function unseal(sealed: string, userId: string, provider: Provider): string {
  const bytes = Buffer.from(sealed, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), bytes.subarray(0, 12))
    .setAAD(Buffer.from(`${userId}:${provider}`))
    .setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
}

export async function saveKey(userId: string, provider: Provider, key: string): Promise<void> {
  const db = await getDb();
  const values = { secret: seal(key, userId, provider), lastFour: key.slice(-4) };
  await db
    .insert(userKey)
    .values({ userId, provider, ...values })
    .onConflictDoUpdate({ target: [userKey.userId, userKey.provider], set: { ...values, createdAt: new Date() } });
}

export async function deleteKey(userId: string, provider: Provider): Promise<void> {
  const db = await getDb();
  await db.delete(userKey).where(and(eq(userKey.userId, userId), eq(userKey.provider, provider)));
}

/** Which keys the learner has saved. Never includes the keys themselves. */
export async function listKeys(userId: string): Promise<{ provider: Provider; lastFour: string }[]> {
  const db = await getDb();
  return db.select({ provider: userKey.provider, lastFour: userKey.lastFour }).from(userKey).where(eq(userKey.userId, userId));
}

export async function ownKey(userId: string, provider: Provider): Promise<string | null> {
  const db = await getDb();
  const [row] = await db.select().from(userKey).where(and(eq(userKey.userId, userId), eq(userKey.provider, provider)));
  if (!row) return null;
  try {
    return unseal(row.secret, userId, provider);
  } catch {
    console.error('A saved AI key could not be opened. KEY_ENCRYPTION_SECRET may have changed.');
    return null;
  }
}

export const siteKey = (provider: Provider) => process.env[SITE_KEYS[provider]] || null;

const WHAT: Record<AiKind, string> = {
  tutor: 'tutor questions', practice: 'quiz and card requests', speech: 'voice messages', import: 'playlist look-ups',
};

/** Requests the learner has left today. Null means they use their own key, so the site doesn't limit them. */
export async function requestsLeft(userId: string, kind: AiKind): Promise<number | null> {
  if ((await listKeys(userId)).some((k) => k.provider === 'groq')) return null;
  return Math.max(0, LIMITS[kind].learner - ((await usedToday(userId))[kind] ?? 0));
}

export type Access = { apiKey: string; giveBack(): Promise<void> };

/** The Groq key to use for this request: the learner's own, or the site's if their daily allowance covers it. */
export async function groqAccess(userId: string, kind: AiKind): Promise<Access> {
  const own = await ownKey(userId, 'groq');
  if (own) return { apiKey: own, giveBack: async () => {} };
  const site = siteKey('groq');
  if (!site) throw new OutOfAllowance('The AI isn’t set up on this site yet. You can add your own free Groq key in Account.');
  const result = await spend(userId, kind);
  if (result === 'ok') return { apiKey: site, giveBack: () => giveBack(userId, kind) };
  throw new OutOfAllowance(
    result === 'learner'
      ? `You’ve used today’s ${LIMITS[kind].learner} ${WHAT[kind]}. You get more tomorrow, or add your own free Groq key in Account to keep going now.`
      : `The site’s shared ${WHAT[kind]} for today are used up. They come back tomorrow, or add your own free Groq key in Account to keep going now.`,
  );
}
