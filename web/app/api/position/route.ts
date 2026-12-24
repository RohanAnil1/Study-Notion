import { z } from 'zod';
import { savePosition } from '@/lib/courses';
import { fromThisSite, refuse } from '@/lib/request';
import { getUser } from '@/lib/session';

const Body = z.object({ lectureId: z.int().positive(), position: z.int().min(0).max(172_800) });

/** Remembers how far into a video the learner is. A plain route so it still arrives as the page closes. */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return refuse(403, 'Not allowed.');
  const user = await getUser();
  if (!user) return refuse(401, 'Please sign in again.');
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return refuse(400, 'That position isn’t valid.');
  const saved = await savePosition(user.id, body.data.lectureId, body.data.position);
  return saved ? new Response(null, { status: 204 }) : refuse(404, 'That lecture isn’t in your courses.');
}
