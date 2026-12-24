import { z } from 'zod';
import { OutOfAllowance } from '@/lib/ai/keys';
import { getLecture } from '@/lib/courses';
import { makeStudySet } from '@/lib/practice/make';
import { explain } from '@/lib/problem';
import { fromThisSite, refuse } from '@/lib/request';
import { getUser } from '@/lib/session';
import { findTranscript } from '@/lib/transcripts/store';

export const maxDuration = 120;

const Body = z.object({ lectureId: z.int().positive() });

/** Makes the quiz and cards for a lecture. Answers once they are ready. */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return refuse(403, 'Not allowed.');
  const user = await getUser();
  if (!user?.adultConfirmedAt) return refuse(401, 'Please sign in again.');
  const body = Body.safeParse(await request.json().catch(() => null));
  const lecture = body.success ? await getLecture(user.id, body.data.lectureId) : null;
  if (!lecture) return refuse(404, 'That lecture isn’t in your courses.');
  const transcript = await findTranscript(user.id, lecture.videoId);
  if (transcript?.status !== 'ready') return refuse(409, 'Practice needs this lecture’s text first.');
  if (transcript.studyStatus === 'ready') return new Response(null, { status: 204 });
  try {
    const result = await makeStudySet(user.id, transcript.id, lecture.title);
    return result === 'ready' ? new Response(null, { status: 204 }) : refuse(409, 'Someone is already making this one. Check again in a minute.');
  } catch (error) {
    return refuse(error instanceof OutOfAllowance ? 429 : 503, explain(error, 'The quiz didn’t come out right. Please try again.'));
  }
}
