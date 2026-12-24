import { z } from 'zod';
import { OutOfAllowance, groqAccess, type Access } from '@/lib/ai/keys';
import { streamAnswer } from '@/lib/ai/models';
import { getLecture } from '@/lib/courses';
import { explain } from '@/lib/problem';
import { fromThisSite, refuse } from '@/lib/request';
import { getUser } from '@/lib/session';
import { findTranscript } from '@/lib/transcripts/store';
import { CitationFilter } from '@/lib/tutor/citations';
import { gatherSources } from '@/lib/tutor/context';
import { asTurns, getExchanges, saveExchange } from '@/lib/tutor/history';
import { tutorPrompt } from '@/lib/tutor/prompt';

export const maxDuration = 60;

const Body = z.object({
  lectureId: z.int().positive(),
  question: z.string().trim().min(1).max(1000),
  time: z.int().min(0).max(172_800),
});

/** Answers a question about a lecture as plain streamed text. A stream that breaks off means the answer is incomplete. */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return refuse(403, 'Not allowed.');
  const user = await getUser();
  if (!user?.adultConfirmedAt) return refuse(401, 'Please sign in again.');
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return refuse(400, 'Write a question of up to 1,000 characters.');
  const { lectureId, question, time } = body.data;

  const lecture = await getLecture(user.id, lectureId);
  if (!lecture) return refuse(404, 'That lecture isn’t in your courses.');
  const transcript = await findTranscript(user.id, lecture.videoId);
  if (transcript?.status !== 'ready') return refuse(409, 'The tutor needs this lecture’s text first.');

  const [{ here, others }, history] = await Promise.all([
    gatherSources({ userId: user.id, lecture, transcriptId: transcript.id, question, time }),
    getExchanges(user.id, lectureId, 2),
  ]);

  let access: Access;
  try {
    access = await groqAccess(user.id, 'tutor');
  } catch (error) {
    return refuse(error instanceof OutOfAllowance ? 429 : 500, explain(error, 'The tutor didn’t answer. Please try again.'));
  }

  // Wait for the first words, so a failure can still be reported properly
  const answer = streamAnswer({
    userId: user.id, apiKey: access.apiKey, system: tutorPrompt(lecture.title, here, others),
    turns: [...asTurns(history), { role: 'user', content: question }], signal: request.signal,
  });
  let first: IteratorResult<string>;
  try {
    first = await answer.next();
    if (first.done) throw new Error('The tutor sent an empty answer');
  } catch (error) {
    await access.giveBack();
    if (request.signal.aborted) return new Response(null, { status: 499 }); // the learner pressed Stop or left
    return refuse(503, explain(error, 'The tutor didn’t answer. Please try again.'));
  }

  const filter = new CitationFilter(here, others);
  const encoder = new TextEncoder();
  let full = '';
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (text: string) => {
        if (!text) return;
        full += text;
        controller.enqueue(encoder.encode(text));
      };
      try {
        send(filter.push(first.value!));
        for await (const piece of answer) send(filter.push(piece));
        send(filter.end());
        await saveExchange(user.id, lectureId, question, full);
        controller.close();
      } catch (error) {
        if (!request.signal.aborted) console.error('The tutor stopped part way:', error);
        controller.error(error);
      }
    },
  });
  return new Response(stream, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } });
}
