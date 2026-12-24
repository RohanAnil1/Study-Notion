/**
 * Tries every key once by taking one short lecture through the whole app: playlist, text, quiz, tutor, speech.
 * Run with: npm run check:keys -- "https://www.youtube.com/playlist?list=..."
 * Uses about five Groq requests and a few minutes of the day's Gemini video. Nothing is saved.
 */
export {};
process.env.LOCAL_DB = 'memory://';
delete process.env.DATABASE_URL;

const { eq } = await import('drizzle-orm');
const { siteKey } = await import('../lib/ai/keys.ts');
const { listen, streamAnswer } = await import('../lib/ai/models.ts');
const { getLecture } = await import('../lib/courses.ts');
const { getDb } = await import('../lib/db/index.ts');
const { card, lecture, question, user } = await import('../lib/db/schema.ts');
const { createCourse } = await import('../lib/import.ts');
const { makeStudySet } = await import('../lib/practice/make.ts');
const { clock } = await import('../lib/study.ts');
const { transcribeVideo } = await import('../lib/transcripts/jobs.ts');
const { findTranscript, getSegments, wantTranscripts } = await import('../lib/transcripts/store.ts');
const { CitationFilter } = await import('../lib/tutor/citations.ts');
const { gatherSources } = await import('../lib/tutor/context.ts');
const { tutorPrompt } = await import('../lib/tutor/prompt.ts');
const { fetchPlaylist, parsePlaylistId } = await import('../lib/youtube.ts');
type Playlist = Awaited<ReturnType<typeof fetchPlaylist>>;

/** Run one check, print how it went, and carry on with the others if it failed. */
async function check<T>(name: string, work: () => Promise<{ value: T; says: string }>): Promise<T | null> {
  const began = Date.now();
  try {
    const { value, says } = await work();
    console.log(`OK      ${name} (${((Date.now() - began) / 1000).toFixed(1)}s): ${says}`);
    return value;
  } catch (error) {
    console.log(`FAILED  ${name}: ${String((error as Error).message ?? error).slice(0, 300)}`);
    process.exitCode = 1;
    return null;
  }
}

const link = process.argv[2];
let playlist: Playlist | null = null;
if (link) {
  playlist = await check('YouTube playlist', async () => {
    const id = parsePlaylistId(link);
    if (!id) throw new Error('That isn’t a playlist link.');
    const value = await fetchPlaylist(id);
    return { value, says: `“${value.title}”, ${value.videos.length} videos, ${value.skipped} left out` };
  });
} else {
  console.log('SKIPPED YouTube playlist: add a playlist link to the command to check it');
}
const short = playlist?.videos.filter((v) => v.seconds >= 60 && v.seconds <= 900).sort((a, b) => a.seconds - b.seconds)[0]
  ?? { id: 'FblABqaKz_U', title: 'How to measure EXECUTION TIME in Python', description: '', seconds: 180 };

const db = await getDb();
const [me] = await db.insert(user).values({ name: 'Check', email: 'check@study-notion.test' }).returning();
const courseId = await createCourse(me!.id, { id: 'check', title: 'Check', description: '', videos: [short], skipped: 0 }, 'Check', [short.id]);
const [row] = await db.select({ id: lecture.id }).from(lecture).where(eq(lecture.courseId, courseId));
const one = (await getLecture(me!.id, row!.id))!;

const text = await check('Gemini reads a lecture', async () => {
  if (!siteKey('gemini')) throw new Error('GEMINI_API_KEY is empty.');
  await wantTranscripts([short.id]);
  await transcribeVideo(short.id, me!.id);
  const value = (await findTranscript(me!.id, short.id))!;
  if (value.status !== 'ready') throw new Error(value.problem ?? 'Gemini is at its limit. Try again later.');
  const segments = await getSegments(value.id);
  return { value, says: `“${short.title}” (${clock(short.seconds)}), ${segments.length} passages, starting “${segments[0]!.text.slice(0, 80)}”` };
});

if (!siteKey('groq')) {
  console.log('FAILED  Groq: GROQ_API_KEY is empty.');
  process.exitCode = 1;
} else {
  if (text) {
    await check('Groq writes a quiz', async () => {
      await makeStudySet(me!.id, text.id, short.title);
      const [questions, cards] = await Promise.all([db.select().from(question), db.select().from(card)]);
      return { value: true, says: `${questions.length} questions and ${cards.length} cards, first “${questions[0]!.prompt}”` };
    });
    await check('Groq tutor', async () => {
      const ask = 'What is the main idea here, and where is it explained?';
      const { here, others } = await gatherSources({ userId: me!.id, lecture: one, transcriptId: text.id, question: ask, time: 0 });
      const filter = new CitationFilter(here, others);
      let answer = '';
      for await (const piece of streamAnswer({ userId: me!.id, apiKey: siteKey('groq')!, system: tutorPrompt(one.title, here, others), turns: [{ role: 'user', content: ask }] })) answer += filter.push(piece);
      answer += filter.end();
      if (!answer.trim()) throw new Error('The answer was empty.');
      const linked = answer.match(/\]\(#/g)?.length ?? 0;
      return { value: true, says: `${linked} linked ${linked === 1 ? 'minute' : 'minutes'}. ${answer.replace(/\s+/g, ' ').slice(0, 200)}` };
    });
  }
  await check('Groq hears speech', async () => {
    const heard = await listen(siteKey('groq')!, new File([silence(1)], 'silence.wav', { type: 'audio/wav' }), 'A question about Python');
    return { value: true, says: heard ? `the recording was accepted, but silence came back as “${heard}”` : 'the recording was accepted, and silence counts as nothing said' };
  });
}
process.exit();

/** A silent WAV file, 16 kHz mono. */
function silence(seconds: number): Uint8Array<ArrayBuffer> {
  const size = seconds * 32_000;
  const bytes = Buffer.alloc(44 + size);
  bytes.write('RIFF', 0); bytes.writeUInt32LE(36 + size, 4); bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(16_000, 24); bytes.writeUInt32LE(32_000, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36); bytes.writeUInt32LE(size, 40);
  return new Uint8Array(bytes);
}
