import { OutOfAllowance, groqAccess, type Access } from '@/lib/ai/keys';
import { listen } from '@/lib/ai/models';
import { getLecture } from '@/lib/courses';
import { explain } from '@/lib/problem';
import { fromThisSite, refuse } from '@/lib/request';
import { getUser } from '@/lib/session';
import { readRecording } from '@/lib/voice/audio';

export const maxDuration = 60;

/** Turns a recorded question into text. The recording is passed on to Groq and never stored. */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return refuse(403, 'Not allowed.');
  const user = await getUser();
  if (!user?.adultConfirmedAt) return refuse(401, 'Please sign in again.');
  const form = await request.formData().catch(() => null);
  const audio = readRecording(form?.get('audio') ?? null);
  if (!audio) return refuse(400, 'That recording was too short or couldn’t be used. Try again.');
  const id = Number(form!.get('lectureId'));
  const lecture = Number.isSafeInteger(id) && id > 0 ? await getLecture(user.id, id) : null;
  if (!lecture) return refuse(404, 'That lecture isn’t in your courses.');

  let access: Access | undefined;
  try {
    access = await groqAccess(user.id, 'speech');
    const text = await listen(access.apiKey, audio, `A question about: ${lecture.title}`);
    return text ? Response.json({ text }) : refuse(422, 'Nothing was heard. Check your microphone and try again.');
  } catch (error) {
    await access?.giveBack();
    return refuse(error instanceof OutOfAllowance ? 429 : 503, explain(error, 'Your voice message wasn’t understood. Please try again.'));
  }
}
