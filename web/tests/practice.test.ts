import { afterAll, beforeEach, expect, test, vi } from 'vitest';
import { eq } from 'drizzle-orm';

process.env.LOCAL_DB = 'memory://';
process.env.GROQ_API_KEY = 'site-key';
const askForJson = vi.hoisted(() => vi.fn());
vi.mock('../lib/ai/models.ts', () => ({ askForJson }));

const { getDb } = await import('../lib/db/index.ts');
const { answer, course, enrollment, lecture, progress, question, transcript, user, video } = await import('../lib/db/schema.ts');
const { requestsLeft } = await import('../lib/ai/keys.ts');
const { LIMITS } = await import('../lib/ai/usage.ts');
const { fillTranscript } = await import('../lib/transcripts/store.ts');
const { checkStudySet, makeStudySet } = await import('../lib/practice/make.ts');
const { getDueCards, gradeCard } = await import('../lib/practice/cards.ts');
const { combine, getKnowledge, levelOf } = await import('../lib/practice/mastery.ts');
const { findQuestion, getQuiz, markChoice, pickPractice, priority } = await import('../lib/practice/quiz.ts');

const DAY = 86_400_000;
const segments = [{ start: 0, text: 'hello' }, { start: 45, text: 'def makes a function' }, { start: 170, text: 'return ends it' }];
const ask = (prompt: string, answer = 0, options = ['a', 'b', 'c', 'd']) => ({ prompt, options, answer, explanation: 'because', at: '0:50' });
const made = {
  summary: 'About functions.',
  topics: [
    { name: 'Defining', at: '0:45', questions: [ask('q1'), ask('q2', 2)], cards: [{ front: 'f1', back: 'b1', at: '0:45' }] },
    { name: 'Returning', at: '2:50', questions: [ask('q3', 3)], cards: [{ front: 'f2', back: 'b2', at: '9:59:59' }] },
  ],
};

const db = await getDb();
const people = await db.insert(user).values([{ name: 'A', email: 'a@x.test' }, { name: 'B', email: 'b@x.test' }]).returning();
const [ada, ben] = people.map((p) => p.id) as [string, string];
await db.insert(video).values(['v1', 'v2'].map((id) => ({ id, seconds: 600 })));
const [python] = await db.insert(course).values({ ownerId: ada, title: 'Python' }).returning();
const [first] = await db.insert(lecture).values(['v1', 'v2'].map((videoId, i) => ({ courseId: python!.id, videoId, number: i + 1, title: `L${i + 1}` }))).returning();
await db.insert(enrollment).values({ userId: ada, courseId: python!.id });
const [text] = await db.insert(transcript).values({ videoId: 'v1' }).returning();
await fillTranscript(text!.id, segments);
const finish = (at: Date | null) => db.insert(progress).values({ userId: ada, lectureId: first!.id, finishedAt: at })
  .onConflictDoUpdate({ target: [progress.userId, progress.lectureId], set: { finishedAt: at } });

beforeEach(() => { askForJson.mockReset().mockResolvedValue(made); });
afterAll(() => vi.restoreAllMocks());

test('unusable questions are dropped, times snap to passages, options are shuffled with the right answer kept', () => {
  const set = checkStudySet({
    summary: ' s ',
    topics: [
      { name: 'T', at: 'nonsense', cards: [{ front: '', back: 'x', at: '0:45' }], questions: [ask('good', 1), ask('repeated', 0, ['a', 'A', 'b', 'c']), ask('three', 0, ['a', 'b', 'c']), ask('no such option', 7), ask('extra')] },
      { name: 'Empty', at: '0:00', cards: [], questions: [] },
    ],
  }, segments);
  expect(set.topics).toHaveLength(1);
  expect(set.topics[0]).toMatchObject({ start: 0, cards: [] });
  expect(set.topics[0]!.questions.map((q) => q.prompt)).toEqual(['good']);
  for (let i = 0; i < 20; i++) {
    const [q] = checkStudySet({ summary: '', topics: [{ name: 'T', at: '0:45', cards: [], questions: [ask('good', 1)] }] }, segments).topics[0]!.questions;
    expect(q!.options[q!.answer]).toBe('b');
    expect(q!.start).toBe(45);
  }
  expect(() => checkStudySet({ summary: '', topics: [] }, segments)).toThrow();
});

test('practice is made once, and a failure costs the learner nothing', async () => {
  askForJson.mockRejectedValueOnce(new Error('busy'));
  await expect(makeStudySet(ada, text!.id, 'L1')).rejects.toThrow('busy');
  expect(await requestsLeft(ada, 'practice')).toBe(LIMITS.practice.learner);
  const results = await Promise.all([makeStudySet(ada, text!.id, 'L1'), makeStudySet(ben, text!.id, 'L1')]);
  expect(results.sort()).toEqual(['busy', 'ready']);
  expect(askForJson).toHaveBeenCalledTimes(2);
  expect(await makeStudySet(ada, text!.id, 'L1')).toBe('busy'); // already there
});

test('a quiz never sends its answers, and only learners on the course can answer', async () => {
  const quiz = await getQuiz(ada, python!.id, first!.id);
  expect(quiz.map((q) => q.prompt)).toEqual(['q1', 'q2', 'q3']);
  expect(JSON.stringify(quiz)).not.toMatch(/"answer"|because/);
  expect(await getQuiz(ben, python!.id, first!.id)).toEqual([]);
  expect(await findQuestion(ben, quiz[0]!.id)).toBeNull();
  expect(await markChoice(ben, quiz[0]!.id, 0)).toBeNull();
  expect(await markChoice(ada, quiz[0]!.id, 9)).toBeNull();
  const right = (await db.select().from(question).where(eq(question.id, quiz[0]!.id)))[0]!.answer;
  expect(await markChoice(ada, quiz[0]!.id, (right + 1) % 4)).toMatchObject({ right: false, answer: right, explanation: 'because', start: 45 });
  expect(await db.select().from(answer)).toHaveLength(1);
});

test('knowledge follows the latest answers', async () => {
  const before = (await getKnowledge(ada, python!.id)).get(first!.id)!;
  expect(before.topics.map((t) => t.level)).toEqual(['weak', 'none']);
  for (const q of await getQuiz(ada, python!.id, first!.id)) {
    const [row] = await db.select().from(question).where(eq(question.id, q.id));
    await markChoice(ada, q.id, row!.answer);
  }
  const after = (await getKnowledge(ada, python!.id)).get(first!.id)!;
  expect(after.topics.map((t) => t.level)).toEqual(['strong', 'fair']);
  expect(after.level).toBe('strong');
  expect((await getKnowledge(ben)).size).toBe(0);
});

test('levels', () => {
  expect([null, 0.2, 0.6, 0.9].map(levelOf)).toEqual(['none', 'weak', 'fair', 'strong']);
  expect(combine([])).toBeNull();
  expect(levelOf(combine([1]))).toBe('fair'); // one right answer isn't proof
  expect(levelOf(combine([0]))).toBe('weak');
});

test('practice asks weak and forgotten things first, and not what was just answered', async () => {
  const now = new Date();
  const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000);
  const wrong = priority(0.3, { score: 0, at: ago(5) }, now);
  const never = priority(null, null, now);
  const oldRight = priority(0.9, { score: 1, at: ago(24 * 20) }, now);
  expect(wrong).toBeGreaterThan(never);
  expect(never).toBeGreaterThan(oldRight);
  expect(priority(0.9, { score: 1, at: ago(2) }, now)).toBeLessThan(0);
  expect(await pickPractice(ada)).toEqual([]); // all three were just answered correctly
  const later = await pickPractice(ada, { now: new Date(now.getTime() + 3 * DAY) });
  expect(later.map((q) => q.topic)).toEqual(['Returning', 'Defining', 'Defining']);
});

test('cards appear once the lecture is finished, then follow their schedule', async () => {
  const start = new Date('2027-01-04T20:00:00Z');
  expect(await getDueCards(ada, 'UTC', start)).toEqual([]);
  await finish(start);
  const cards = await getDueCards(ada, 'UTC', start);
  expect(cards.map((c) => c.front)).toEqual(['f1', 'f2']);
  expect(cards[1]!.start).toBe(170); // the impossible time moved to a real passage
  expect(cards[0]!.isNew).toBe(true);
  expect(cards[0]!.days.easy).toBeGreaterThan(cards[0]!.days.good);
  expect(cards[0]!.days.good).toBeGreaterThanOrEqual(cards[0]!.days.hard);

  expect(await gradeCard(ben, cards[0]!.id, 'good', start)).toBe(false);
  expect(await gradeCard(ada, cards[0]!.id, 'good', start)).toBe(true);
  expect((await getDueCards(ada, 'UTC', start)).map((c) => c.front)).toEqual(['f2']);

  // Due from the morning of that day, not from the hour it was last reviewed
  const dueDay = new Date(start.getTime() + cards[0]!.days.good * DAY);
  dueDay.setUTCHours(6);
  expect((await getDueCards(ada, 'UTC', new Date(dueDay.getTime() - DAY))).map((c) => c.front)).toEqual(['f2']);
  const due = await getDueCards(ada, 'UTC', dueDay);
  expect(due.map((c) => c.front)).toEqual(['f1', 'f2']);
  expect(due[0]!.isNew).toBe(false);
  await gradeCard(ada, cards[0]!.id, 'again', dueDay);
  expect((await getDueCards(ada, 'UTC', new Date(dueDay.getTime() + 2 * DAY))).map((c) => c.front)).toContain('f1');
});
