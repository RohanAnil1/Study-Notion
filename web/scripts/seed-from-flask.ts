/**
 * Fills the local database with the two courses from the Flask app, plus test learners.
 * Run with: npm run db:seed
 * Won't touch an existing local database unless you add: -- --reset
 * The Flask database is opened read-only.
 */
import { existsSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { hashPassword } from 'better-auth/crypto';
import { TEST_PASSWORD, TEST_USERS } from '../lib/test-users.ts';

if (process.env.DATABASE_URL) {
  console.error('DATABASE_URL is set. This script only fills the local database.');
  process.exit(1);
}
const local = process.env.LOCAL_DB ?? fileURLToPath(new URL('../.data/postgres', import.meta.url));
if (existsSync(local) && !process.argv.includes('--reset')) {
  console.error('A local database already exists. To erase it and start again, stop the dev server and run: npm run db:seed -- --reset');
  process.exit(1);
}
rmSync(local, { recursive: true, force: true });

const { getDb } = await import('../lib/db/index.ts');
const { account, course, enrollment, lecture, progress, user, video } = await import('../lib/db/schema.ts');
const db = await getDb();
const flask = new DatabaseSync(fileURLToPath(new URL('../../instance/app.db', import.meta.url)), { readOnly: true });
const when = (value: unknown) => (value ? new Date(`${String(value).replace(' ', 'T')}Z`) : null);
type Row = Record<string, string | number | null>;
const read = (sql: string, ...args: number[]) => flask.prepare(sql).all(...args) as Row[];

const password = await hashPassword(TEST_PASSWORD);
const ids = {} as Record<(typeof TEST_USERS)[number]['key'], string>;
for (const { key, email, name } of TEST_USERS) {
  const [created] = await db.insert(user).values({ email, name, emailVerified: true, adultConfirmedAt: new Date() }).returning();
  ids[key] = created!.id;
  await db.insert(account).values({ userId: created!.id, accountId: created!.id, providerId: 'credential', password });
}

const lectureIds = new Map<number, number>(); // Flask id -> new id
const courses: { id: number; lectures: number[] }[] = [];
for (const c of read('select c.*, k.name as category from course c left join category k on k.id = c.category_id order by c.id')) {
  const [made] = await db.insert(course).values({
    ownerId: ids.you, title: String(c.title), description: String(c.description ?? ''),
    category: c.category as string | null, isPublished: Boolean(c.is_published), createdAt: when(c.created_at)!,
  }).returning();
  const rows = read(
    'select l.* from lecture l join section s on s.id = l.section_id where s.course_id = ? and l.video_id is not null order by s."order", s.id, l."order", l.id',
    Number(c.id),
  );
  await db.insert(video).values(rows.map((l) => ({ id: String(l.video_id), seconds: Number(l.duration ?? 0) }))).onConflictDoNothing();
  const added = await db.insert(lecture).values(rows.map((l, i) => ({
    courseId: made!.id, videoId: String(l.video_id), number: i + 1, title: String(l.title), description: String(l.description ?? ''),
  }))).returning({ id: lecture.id });
  rows.forEach((l, i) => lectureIds.set(Number(l.id), added[i]!.id));
  courses.push({ id: made!.id, lectures: added.map((l) => l.id) });

  const [mine] = read('select * from enrollment where user_id = 2 and course_id = ?', Number(c.id));
  if (mine) await db.insert(enrollment).values({
    userId: ids.you, courseId: made!.id, enrolledAt: when(mine.enrolled_at)!, lastStudiedAt: when(mine.last_accessed),
  });
  console.log(`${c.title}: ${rows.length} lectures`);
}
const opened = read('select * from lecture_progress where user_id = 2').filter((p) => lectureIds.has(Number(p.lecture_id)));
await db.insert(progress).values(opened.map((p) => ({
  userId: ids.you, lectureId: lectureIds.get(Number(p.lecture_id))!, position: Number(p.current_position ?? 0),
  openedAt: when(p.last_watched)!, finishedAt: p.completed ? when(p.last_watched) : null,
})));
console.log(`Your progress: ${opened.length} lectures opened, ${opened.filter((p) => p.completed).length} finished`);

// Test learners in the states Home has to handle
const DAY = 86_400_000;
async function studied(who: keyof typeof ids, which: { id: number; lectures: number[] }, count: number, days: number) {
  const last = Date.now() - days * DAY;
  await db.insert(enrollment).values({ userId: ids[who], courseId: which.id, lastStudiedAt: new Date(last) });
  if (count) await db.insert(progress).values(which.lectures.slice(0, count).map((lectureId, i) => {
    const at = new Date(last - (count - i) * 60_000);
    return { userId: ids[who], lectureId, openedAt: at, finishedAt: at };
  }));
}
const [python, html] = courses as [(typeof courses)[number], (typeof courses)[number]];
await studied('returning', python, 31, 4);
await studied('returning', html, 9, 12);
await studied('finished', html, html.lectures.length, 1);
await studied('long', python, 90, 0);
process.exit(0);
