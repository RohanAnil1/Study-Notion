'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { eq } from 'drizzle-orm';
import { deleteKey, saveKey, type Provider } from '@/lib/ai/keys';
import { keyWorks } from '@/lib/ai/models';
import { getAuth, googleSignIn, testSignIn } from '@/lib/auth';
import { deleteCourse, deleteLearner, leaveCourse, saveReview, updateCourse } from '@/lib/catalog';
import { getLecture, recordProgress, savePlan, startCourse } from '@/lib/courses';
import { getDb } from '@/lib/db';
import { user } from '@/lib/db/schema';
import { createCourse, previewPlaylist } from '@/lib/import';
import { WEEK } from '@/lib/plan';
import { GRADES, gradeCard, type CardGrade } from '@/lib/practice/cards';
import { makeQuietly } from '@/lib/practice/make';
import { markChoice, type Marked } from '@/lib/practice/quiz';
import { explain } from '@/lib/problem';
import { getUser, requireUser } from '@/lib/session';
import { TEST_PASSWORD, TEST_USERS } from '@/lib/test-users';
import { prepareAhead } from '@/lib/transcripts/jobs';
import { addOwnTranscript, findTranscript } from '@/lib/transcripts/store';
import { clearExchanges } from '@/lib/tutor/history';

const isId = (id: unknown): id is number => Number.isSafeInteger(id) && (id as number) > 0;

export async function signInWithGoogle() {
  if (!googleSignIn) return;
  const auth = await getAuth();
  const { url } = await auth.api.signInSocial({ body: { provider: 'google', callbackURL: '/' } });
  if (url) redirect(url);
}

/** Local development only. */
export async function signInAsTestUser(form: FormData) {
  if (!testSignIn) return;
  const chosen = TEST_USERS.find((u) => u.key === form.get('key'));
  if (!chosen) return;
  const auth = await getAuth();
  await auth.api.signInEmail({ body: { email: chosen.email, password: TEST_PASSWORD } });
  redirect('/');
}

export async function signOut() {
  const auth = await getAuth();
  await auth.api.signOut({ headers: await headers() });
  redirect('/sign-in');
}

export async function confirmAdult(form: FormData) {
  const current = await getUser();
  if (!current) redirect('/sign-in');
  if (form.get('adult') !== 'on') return;
  const db = await getDb();
  await db.update(user).set({ adultConfirmedAt: new Date() }).where(eq(user.id, current.id));
  redirect('/');
}

export async function start(courseId: number) {
  const { id } = await requireUser();
  if (!isId(courseId) || !(await startCourse(id, courseId))) return;
  after(() => prepareAhead(id, courseId));
  redirect(`/?course=${courseId}`);
}

export async function markOpened(lectureId: number) {
  const { id } = await requireUser();
  const lecture = isId(lectureId) ? await getLecture(id, lectureId) : null;
  if (!lecture) return;
  await recordProgress(id, lectureId);
  after(() => prepareAhead(id, lecture.courseId, lectureId));
}

export async function markFinished(lectureId: number, finished: boolean) {
  const { id } = await requireUser();
  const lecture = isId(lectureId) ? await getLecture(id, lectureId) : null;
  if (!lecture) return;
  await recordProgress(id, lectureId, finished === true);
  revalidatePath(`/lecture/${lectureId}`);
  if (finished !== true) return;
  // Cards for a finished lecture join the learner's reviews, so get them made
  after(async () => {
    const transcript = await findTranscript(id, lecture.videoId);
    if (transcript?.status === 'ready' && transcript.studyStatus !== 'ready') await makeQuietly(id, transcript.id, lecture.title);
  });
}

export type FormState = { message: string } | null;

export async function importPlaylist(playlistId: string, _: FormState, form: FormData): Promise<FormState> {
  const { id } = await requireUser();
  let courseId: number;
  try {
    const playlist = await previewPlaylist(id, String(playlistId));
    courseId = await createCourse(id, playlist, String(form.get('title') ?? ''), form.getAll('video').map(String));
  } catch (error) {
    return { message: explain(error, 'The course wasn’t created. Please try again.') };
  }
  after(() => prepareAhead(id, courseId));
  redirect(`/?course=${courseId}`);
}

export async function planCourse(courseId: number, form: FormData) {
  const { id } = await requireUser();
  const days = WEEK.filter((day) => form.getAll('day').includes(String(day)));
  const minutes = Number(form.get('minutes'));
  if (!isId(courseId) || !days.length || !Number.isInteger(minutes) || minutes < 5 || minutes > 600) return;
  await savePlan(id, courseId, { days, minutes });
  revalidatePath('/');
}

export async function addTranscript(lectureId: number, _: FormState, form: FormData): Promise<FormState> {
  const { id } = await requireUser();
  const lecture = isId(lectureId) ? await getLecture(id, lectureId) : null;
  if (!lecture) return { message: 'That lecture isn’t in your courses.' };
  const text = String(form.get('text') ?? '');
  if (text.length > 900_000) return { message: 'That text is too long for one lecture.' };
  try {
    await addOwnTranscript(id, lecture.videoId, text);
  } catch (error) {
    return { message: explain(error, 'The text wasn’t saved. Please try again.') };
  }
  revalidatePath(`/lecture/${lectureId}`);
  return null;
}

const isProvider = (value: unknown): value is Provider => value === 'groq' || value === 'gemini';

export async function addKey(provider: Provider, _: FormState, form: FormData): Promise<FormState> {
  const { id } = await requireUser();
  const key = String(form.get('key') ?? '').trim();
  if (!isProvider(provider)) return null;
  if (!/^[\w.-]{20,300}$/.test(key)) return { message: 'That doesn’t look like a whole key. Copy it again.' };
  try {
    if (!(await keyWorks(provider, key))) return { message: `${provider === 'groq' ? 'Groq' : 'Google'} didn’t accept that key.` };
    await saveKey(id, provider, key);
  } catch (error) {
    return { message: explain(error, 'The key wasn’t saved. Please try again.') };
  }
  revalidatePath('/account');
  return null;
}

export async function removeKey(provider: Provider) {
  const { id } = await requireUser();
  if (isProvider(provider)) await deleteKey(id, provider);
  revalidatePath('/account');
}

/** Deletes the learner with their courses, progress, keys and messages. */
export async function deleteAccount(_: FormState, form: FormData): Promise<FormState> {
  const { id, email } = await requireUser();
  if (String(form.get('email') ?? '').trim().toLowerCase() !== email.toLowerCase()) return { message: 'Type your email address exactly to delete your account.' };
  const auth = await getAuth();
  await auth.api.signOut({ headers: await headers() });
  await deleteLearner(id);
  redirect('/sign-in');
}

export async function forgetTutor(lectureId: number) {
  const { id } = await requireUser();
  if (isId(lectureId)) await clearExchanges(id, lectureId);
}

/** Marks a chosen option. Null means the question isn't available to this learner. */
export async function answerQuestion(questionId: number, choice: number): Promise<Marked | null> {
  const { id } = await requireUser();
  return isId(questionId) && Number.isInteger(choice) ? markChoice(id, questionId, choice) : null;
}

export async function reviewCard(cardId: number, grade: CardGrade): Promise<boolean> {
  const { id } = await requireUser();
  return isId(cardId) && GRADES.includes(grade) ? gradeCard(id, cardId, grade) : false;
}

/** Text from a form, trimmed and cut to a sensible length. */
const field = (form: FormData, name: string, longest: number) => String(form.get(name) ?? '').trim().slice(0, longest);

export async function saveCourse(courseId: number, _: FormState, form: FormData): Promise<FormState> {
  const { id } = await requireUser();
  const title = field(form, 'title', 200);
  if (!title) return { message: 'Give the course a name.' };
  const category = field(form, 'category', 60);
  const saved = isId(courseId) && (await updateCourse(id, courseId, {
    title, description: field(form, 'description', 5000), category: category || null, isPublished: form.get('published') === 'on',
  }));
  if (!saved) return { message: 'Only the owner can change this course.' };
  redirect(`/course/${courseId}`);
}

export async function removeCourse(courseId: number): Promise<FormState> {
  const { id } = await requireUser();
  const result = isId(courseId) ? await deleteCourse(id, courseId) : 'not-yours';
  if (result === 'in-use') return { message: 'Other learners are studying this course, so it can’t be deleted. You can stop sharing it, or take it off your own list.' };
  if (result === 'not-yours') return { message: 'Only the owner can delete this course.' };
  redirect('/library');
}

export async function leave(courseId: number) {
  const { id } = await requireUser();
  if (isId(courseId)) await leaveCourse(id, courseId);
  redirect('/library');
}

export async function reviewCourse(courseId: number, _: FormState, form: FormData): Promise<FormState> {
  const { id } = await requireUser();
  const rating = Number(form.get('rating'));
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { message: 'Choose a rating from 1 to 5.' };
  if (!isId(courseId) || !(await saveReview(id, courseId, rating, field(form, 'body', 1000)))) return { message: 'Finish a lecture of this course before reviewing it.' };
  revalidatePath(`/course/${courseId}`);
  return null;
}
