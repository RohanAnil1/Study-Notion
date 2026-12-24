import { beforeEach, expect, test, vi } from 'vitest';
import { eq } from 'drizzle-orm';

process.env.LOCAL_DB = 'memory://';
process.env.GEMINI_API_KEY = 'site-key';
vi.spyOn(console, 'error').mockImplementation(() => {});
const read = vi.hoisted(() => vi.fn());
vi.mock('../lib/transcripts/gemini.ts', () => ({ transcribeYouTube: read }));

const { getDb } = await import('../lib/db/index.ts');
const { course, enrollment, lecture, siteUsage, transcript, usage, user, video } = await import('../lib/db/schema.ts');
const { catchUp, prepareAhead, transcribeVideo } = await import('../lib/transcripts/jobs.ts');
const { addOwnTranscript, findTranscript, getSegments, wantTranscripts } = await import('../lib/transcripts/store.ts');
const { choosePassages, findMoments, gatherSources } = await import('../lib/tutor/context.ts');

const db = await getDb();
const people = await db.insert(user).values([{ name: 'A', email: 'a@x.test' }, { name: 'B', email: 'b@x.test' }]).returning();
const [ada, ben] = people.map((p) => p.id) as [string, string];
await db.insert(video).values([...['v1', 'v2', 'v3', 'v4', 'v5'].map((id) => ({ id, seconds: 600 })), { id: 'huge', seconds: 28_000 }, { id: 'live', seconds: 0 }]);
const [made] = await db.insert(course).values({ ownerId: ada, title: 'Python' }).returning();
const lectures = await db.insert(lecture).values(['v1', 'v2', 'v3', 'v4', 'v5'].map((videoId, i) => ({ courseId: made!.id, videoId, number: i + 1, title: `L${i + 1}` }))).returning();
await db.insert(enrollment).values({ userId: ada, courseId: made!.id });

const words = (text: string) => ({ segments: [{ start: 0, text: 'welcome back' }, { start: 30, text }] });
const row = async (videoId: string) => (await db.select().from(transcript).where(eq(transcript.videoId, videoId)))[0];
beforeEach(() => { read.mockReset().mockResolvedValue(words('a function is reusable code')); });

test('starting a course reads the first three lectures, once each', async () => {
  await Promise.all([prepareAhead(ada, made!.id), prepareAhead(ada, made!.id)]);
  expect(read.mock.calls.map(([o]) => o.videoId).sort()).toEqual(['v1', 'v2', 'v3']);
  expect(await row('v3')).toMatchObject({ status: 'ready', userId: null });
  expect(await row('v4')).toBeUndefined();
  await prepareAhead(ben, made!.id); // not Ben's course
  expect(read).toHaveBeenCalledTimes(3);
});

test('a limit puts the lecture back in line, a refusal is final', async () => {
  await wantTranscripts(['v4', 'v5']);
  read.mockRejectedValue(Object.assign(new Error('slow down'), { status: 429 }));
  expect(await transcribeVideo('v4')).toBe('later');
  expect(await row('v4')).toMatchObject({ status: 'waiting', attempts: 0 });

  read.mockRejectedValue(Object.assign(new Error('private'), { status: 403 }));
  expect(await transcribeVideo('v5')).toBe('failed');
  expect((await row('v5'))!.problem).toContain('public videos');
  read.mockResolvedValue(words('x'));
  expect(await transcribeVideo('v5')).toBe('skipped');
});

test('the daily job finishes what was waiting', async () => {
  read.mockResolvedValue(words('classes and objects'));
  expect(await catchUp()).toEqual({ read: 1 });
  expect((await row('v4'))!.status).toBe('ready');
});

test('stays inside the daily video limit', async () => {
  await wantTranscripts(['huge', 'live']);
  expect(await transcribeVideo('huge')).toBe('later');
  expect((await row('huge'))!.status).toBe('waiting');
  expect(await transcribeVideo('live')).toBe('failed');
  const [used] = await db.select().from(siteUsage).where(eq(siteUsage.kind, 'video-seconds'));
  expect(used!.count).toBe(6 * 600); // v1 to v5, with v4 asked for twice
  expect(await transcribeVideo('huge', ada, 'her-own-key')).toBe('ready');
  expect(read.mock.calls.at(-1)![0].apiKey).toBe('her-own-key');
});

test('one learner cannot use up everyone’s video hours', async () => {
  await db.delete(siteUsage);
  await db.delete(usage);
  await db.insert(video).values(['a', 'b', 'c'].map((id) => ({ id, seconds: 5000 })));
  await wantTranscripts(['a', 'b', 'c']);
  expect(await transcribeVideo('a', ben)).toBe('ready');
  expect(await transcribeVideo('b', ben)).toBe('later'); // his 2.5 hours would run over
  expect((await db.select().from(siteUsage))[0]!.count).toBe(5000); // and nothing is taken from the others
  expect(await transcribeVideo('b', ada)).toBe('ready');
  expect(await transcribeVideo('c')).toBe('ready'); // the daily job picks up what is left
});

test('text a learner adds is only theirs, and can replace a failed reading', async () => {
  await addOwnTranscript(ada, 'v5', '0:00 my own notes\n1:00 about generators');
  const mine = await findTranscript(ada, 'v5');
  expect(mine).toMatchObject({ status: 'ready', userId: ada });
  expect((await getSegments(mine!.id)).map((s) => s.start)).toEqual([0, 60]);
  expect((await findTranscript(ben, 'v5'))!.status).toBe('failed');
  expect(await findMoments(ben, made!.id, 'generators', { limit: 5 })).toEqual([]);
  expect((await findMoments(ada, made!.id, 'what is a generator', { limit: 5 }))[0]).toMatchObject({ number: 5, start: 60 });
  await expect(addOwnTranscript(ada, 'v5', 'no times here')).rejects.toThrow('no times');
});

test('the tutor is shown this lecture and matching passages from others', async () => {
  const found = await findTranscript(ada, 'v1');
  const { here, others } = await gatherSources({ userId: ada, lecture: lectures[0]!, transcriptId: found!.id, question: 'how do classes relate to a function?', time: 0 });
  expect(here.segments).toHaveLength(2);
  expect(others.map((o) => o.number)).toContain(4);
  expect(others.map((o) => o.number)).not.toContain(1);
});

test('odd questions never break the search', async () => {
  for (const q of ['', '???', 'the of a', "it's & | ! <-> (x", '🐍', "'; drop table user; --"]) expect(await findMoments(ada, made!.id, q, { limit: 5 })).toEqual([]);
});

test('choosePassages keeps what was just said and what matches, within the budget', () => {
  const all = Array.from({ length: 200 }, (_, i) => ({ start: i * 20, text: 'x'.repeat(300) }));
  const chosen = choosePassages(all, [3000, 3600], 1000, 6000);
  expect(chosen.reduce((n, s) => n + s.text.length, 0)).toBeLessThanOrEqual(6000);
  expect(chosen.map((s) => s.start)).toEqual(expect.arrayContaining([1000, 980, 3000, 3600]));
  expect(chosen.map((s) => s.start)).toEqual([...chosen.map((s) => s.start)].sort((a, b) => a - b));
  expect(choosePassages(all.slice(0, 5), [], 0, 6000)).toHaveLength(5);
});
