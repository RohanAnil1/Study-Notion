import { getLecture } from '@/lib/courses';
import { refuse } from '@/lib/request';
import { getUser } from '@/lib/session';
import { findTranscript } from '@/lib/transcripts/store';

/** Lets an open lecture page find out when its text is ready. */
export async function GET(request: Request) {
  const user = await getUser();
  if (!user) return refuse(401, 'Please sign in again.');
  const id = Number(new URL(request.url).searchParams.get('lecture'));
  const lecture = Number.isSafeInteger(id) && id > 0 ? await getLecture(user.id, id) : null;
  if (!lecture) return refuse(404, 'That lecture isn’t in your courses.');
  const found = await findTranscript(user.id, lecture.videoId);
  return Response.json({ status: found?.status ?? 'waiting', study: found?.studyStatus ?? 'none' });
}
