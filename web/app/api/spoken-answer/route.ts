import { OutOfAllowance, groqAccess, type Access } from '@/lib/ai/keys';
import { listen } from '@/lib/ai/models';
import { findQuestion } from '@/lib/practice/quiz';
import { explain } from '@/lib/problem';
import { fromThisSite, refuse } from '@/lib/request';
import { getUser } from '@/lib/session';
import { readRecording } from '@/lib/voice/audio';
import { markInWords } from '@/lib/voice/grade';

export const maxDuration = 60;

/** Marks an answer given in the learner's own words, spoken or typed. The recording is never stored. */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return refuse(403, 'Not allowed.');
  const user = await getUser();
  if (!user?.adultConfirmedAt) return refuse(401, 'Please sign in again.');
  const form = await request.formData().catch(() => null);
  const id = Number(form?.get('questionId'));
  const found = Number.isSafeInteger(id) && id > 0 ? await findQuestion(user.id, id) : null;
  if (!found) return refuse(404, 'This question is no longer available.');

  let said = String(form!.get('text') ?? '').trim().slice(0, 1000);
  if (!said) {
    const audio = readRecording(form!.get('audio'));
    if (!audio) return refuse(400, 'That recording was too short or couldn’t be used. Try again.');
    let access: Access | undefined;
    try {
      access = await groqAccess(user.id, 'speech');
      said = (await listen(access.apiKey, audio, found.question.prompt)).slice(0, 1000);
    } catch (error) {
      await access?.giveBack();
      return refuse(error instanceof OutOfAllowance ? 429 : 503, explain(error, 'Your answer wasn’t understood. Please try again.'));
    }
    if (!said) return refuse(422, 'Nothing was heard. Check your microphone and try again.');
  }
  try {
    const mark = await markInWords(user.id, id, said);
    return mark ? Response.json({ said, ...mark }) : refuse(404, 'This question is no longer available.');
  } catch (error) {
    return refuse(error instanceof OutOfAllowance ? 429 : 503, explain(error, 'Your answer wasn’t marked. Please try again.'));
  }
}
