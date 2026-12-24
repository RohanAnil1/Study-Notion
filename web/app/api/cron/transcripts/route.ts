import { createHash, timingSafeEqual } from 'node:crypto';
import { refuse } from '@/lib/request';
import { catchUp } from '@/lib/transcripts/jobs';

export const maxDuration = 300;

const digest = (text: string) => createHash('sha256').update(text).digest();

/** Reads lectures left waiting by the daily limit. Vercel calls this once a day with the secret (see vercel.json). */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const sent = request.headers.get('authorization') ?? '';
  if (!secret || !timingSafeEqual(digest(sent), digest(`Bearer ${secret}`))) return refuse(401, 'Not allowed.');
  return Response.json(await catchUp());
}
