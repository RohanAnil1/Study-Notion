import { sql } from 'drizzle-orm';
import {
  bigint, boolean, check, customType, date, doublePrecision, index, integer, pgTable, primaryKey, real, text, timestamp,
  unique, uuid,
} from 'drizzle-orm/pg-core';

const moment = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => moment('created_at').notNull().defaultNow();
const updatedAt = () => moment('updated_at').notNull().defaultNow();
const searchable = customType<{ data: string }>({ dataType: () => 'tsvector' });
const serialId = () => bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity();

// --- Sign-in (columns are set by Better Auth) ---

export const user = pgTable('user', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  adultConfirmedAt: moment('adult_confirmed_at'), // Gemini's terms require users to be 18 or over
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

const userId = () => uuid('user_id').notNull().references(() => user.id, { onDelete: 'cascade' });

export const session = pgTable('session', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: userId(),
  token: text('token').notNull().unique(),
  expiresAt: moment('expires_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index('session_user_id_idx').on(t.userId)]);

export const account = pgTable('account', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: userId(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: moment('access_token_expires_at'),
  refreshTokenExpiresAt: moment('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index('account_user_id_idx').on(t.userId)]);

export const verification = pgTable('verification', {
  id: uuid('id').primaryKey().defaultRandom(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: moment('expires_at').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [index('verification_identifier_idx').on(t.identifier)]);

// --- Courses ---

/** One YouTube video. Anything made from it is shared by every course that includes it. */
export const video = pgTable('video', {
  id: text('id').primaryKey(), // YouTube's own id
  seconds: integer('seconds').notNull().default(0), // 0 means not known
  createdAt: createdAt(),
}, (t) => [check('video_seconds_positive', sql`${t.seconds} >= 0`)]);

export const course = pgTable('course', {
  id: serialId(),
  ownerId: uuid('owner_id').references(() => user.id, { onDelete: 'set null' }), // empty once the owner has left
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  category: text('category'),
  playlistId: text('playlist_id'),
  isPublished: boolean('is_published').notNull().default(false),
  createdAt: createdAt(),
}, (t) => [
  index('course_owner_id_idx').on(t.ownerId),
  index('course_published_idx').on(t.createdAt).where(sql`${t.isPublished}`),
]);

export const lecture = pgTable('lecture', {
  id: serialId(),
  courseId: bigint('course_id', { mode: 'number' }).notNull().references(() => course.id, { onDelete: 'cascade' }),
  videoId: text('video_id').notNull().references(() => video.id),
  number: integer('number').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
}, (t) => [
  unique('lecture_course_number_key').on(t.courseId, t.number),
  index('lecture_video_id_idx').on(t.videoId),
]);

export const enrollment = pgTable('enrollment', {
  userId: userId(),
  courseId: bigint('course_id', { mode: 'number' }).notNull().references(() => course.id, { onDelete: 'cascade' }),
  enrolledAt: moment('enrolled_at').notNull().defaultNow(),
  lastStudiedAt: moment('last_studied_at'),
}, (t) => [
  primaryKey({ columns: [t.userId, t.courseId] }),
  index('enrollment_course_id_idx').on(t.courseId),
]);

export const progress = pgTable('progress', {
  userId: userId(),
  lectureId: bigint('lecture_id', { mode: 'number' }).notNull().references(() => lecture.id, { onDelete: 'cascade' }),
  position: integer('position').notNull().default(0), // seconds into the video
  openedAt: moment('opened_at').notNull().defaultNow(),
  finishedAt: moment('finished_at'),
}, (t) => [
  primaryKey({ columns: [t.userId, t.lectureId] }),
  index('progress_lecture_id_idx').on(t.lectureId),
  check('progress_position_positive', sql`${t.position} >= 0`),
]);

/** The days and minutes a learner plans to study a course. `days` holds 0 (Sunday) to 6 (Saturday). */
export const plan = pgTable('plan', {
  userId: userId(),
  courseId: bigint('course_id', { mode: 'number' }).notNull().references(() => course.id, { onDelete: 'cascade' }),
  days: integer('days').array().notNull(),
  minutes: integer('minutes').notNull(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.courseId] }),
  index('plan_course_id_idx').on(t.courseId),
  check('plan_minutes_range', sql`${t.minutes} between 5 and 600`),
]);

export const review = pgTable('review', {
  userId: userId(),
  courseId: bigint('course_id', { mode: 'number' }).notNull().references(() => course.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull(),
  body: text('body').notNull().default(''),
  createdAt: createdAt(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.courseId] }),
  index('review_course_id_idx').on(t.courseId),
  check('review_rating_range', sql`${t.rating} between 1 and 5`),
]);

// --- What is said in a video ---

/**
 * One reading of a video. A row without a user is made by Gemini and shared by everyone.
 * A row with a user was added by that learner and only they see it, so nobody can change what others study.
 */
export const transcript = pgTable('transcript', {
  id: serialId(),
  videoId: text('video_id').notNull().references(() => video.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => user.id, { onDelete: 'cascade' }),
  status: text('status', { enum: ['waiting', 'working', 'ready', 'failed'] }).notNull().default('waiting'),
  attempts: integer('attempts').notNull().default(0),
  problem: text('problem'),
  studyStatus: text('study_status', { enum: ['none', 'working', 'ready', 'failed'] }).notNull().default('none'),
  studyAttempts: integer('study_attempts').notNull().default(0),
  summary: text('summary').notNull().default(''),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [
  unique('transcript_video_user_key').on(t.videoId, t.userId).nullsNotDistinct(),
  index('transcript_user_id_idx').on(t.userId),
  index('transcript_waiting_idx').on(t.createdAt).where(sql`${t.status} in ('waiting', 'working', 'failed')`),
]);

const transcriptId = () =>
  bigint('transcript_id', { mode: 'number' }).notNull().references(() => transcript.id, { onDelete: 'cascade' });

export const segment = pgTable('segment', {
  transcriptId: transcriptId(),
  start: integer('start').notNull(), // seconds into the video
  text: text('text').notNull(),
  words: searchable('words').generatedAlwaysAs(sql`to_tsvector('english', text)`),
}, (t) => [
  primaryKey({ columns: [t.transcriptId, t.start] }),
  index('segment_words_idx').using('gin', t.words),
]);

// --- Practice ---

export const topic = pgTable('topic', {
  id: serialId(),
  transcriptId: transcriptId(),
  name: text('name').notNull(),
  start: integer('start').notNull(),
}, (t) => [index('topic_transcript_id_idx').on(t.transcriptId)]);

const topicId = () => bigint('topic_id', { mode: 'number' }).notNull().references(() => topic.id, { onDelete: 'cascade' });

export const question = pgTable('question', {
  id: serialId(),
  topicId: topicId(),
  prompt: text('prompt').notNull(),
  options: text('options').array().notNull(),
  answer: integer('answer').notNull(), // position in options
  explanation: text('explanation').notNull(),
  start: integer('start').notNull(),
}, (t) => [index('question_topic_id_idx').on(t.topicId)]);

export const card = pgTable('card', {
  id: serialId(),
  topicId: topicId(),
  front: text('front').notNull(),
  back: text('back').notNull(),
  start: integer('start').notNull(),
}, (t) => [index('card_topic_id_idx').on(t.topicId)]);

/** One answer to a question. `score` is 0 to 1, because a spoken answer can be partly right. */
export const answer = pgTable('answer', {
  id: serialId(),
  userId: userId(),
  questionId: bigint('question_id', { mode: 'number' }).notNull().references(() => question.id, { onDelete: 'cascade' }),
  score: real('score').notNull(),
  spoken: boolean('spoken').notNull().default(false),
  createdAt: createdAt(),
}, (t) => [
  index('answer_user_question_idx').on(t.userId, t.questionId, t.createdAt),
  index('answer_question_id_idx').on(t.questionId),
  check('answer_score_range', sql`${t.score} between 0 and 1`),
]);

/** When a learner should next see a card, as worked out by FSRS. */
export const cardSchedule = pgTable('card_schedule', {
  userId: userId(),
  cardId: bigint('card_id', { mode: 'number' }).notNull().references(() => card.id, { onDelete: 'cascade' }),
  due: moment('due').notNull(),
  stability: doublePrecision('stability').notNull(),
  difficulty: doublePrecision('difficulty').notNull(),
  scheduledDays: integer('scheduled_days').notNull(),
  reps: integer('reps').notNull(),
  lapses: integer('lapses').notNull(),
  lastReview: moment('last_review').notNull(),
  firstReview: moment('first_review').notNull(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.cardId] }),
  index('card_schedule_due_idx').on(t.userId, t.due),
  index('card_schedule_card_id_idx').on(t.cardId),
]);

// --- AI ---

export const tutorMessage = pgTable('tutor_message', {
  id: serialId(),
  userId: userId(),
  lectureId: bigint('lecture_id', { mode: 'number' }).notNull().references(() => lecture.id, { onDelete: 'cascade' }),
  question: text('question').notNull(),
  answer: text('answer').notNull(),
  createdAt: createdAt(),
}, (t) => [
  index('tutor_message_user_lecture_idx').on(t.userId, t.lectureId, t.createdAt),
  index('tutor_message_lecture_id_idx').on(t.lectureId),
]);

/** A learner's own AI key, encrypted. Only the last four characters are ever shown. */
export const userKey = pgTable('user_key', {
  userId: userId(),
  provider: text('provider', { enum: ['groq', 'gemini'] }).notNull(),
  secret: text('secret').notNull(),
  lastFour: text('last_four').notNull(),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.provider] })]);

export type AiKind = 'tutor' | 'practice' | 'speech' | 'import';
type UsageKind = AiKind | 'video-seconds';

export const usage = pgTable('usage', {
  userId: userId(),
  day: date('day').notNull(),
  kind: text('kind').$type<UsageKind>().notNull(),
  count: integer('count').notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.day, t.kind] })]);

/** Requests made with the site's own keys, by everyone together. */
export const siteUsage = pgTable('site_usage', {
  day: date('day').notNull(),
  kind: text('kind').$type<UsageKind>().notNull(),
  count: integer('count').notNull(),
}, (t) => [primaryKey({ columns: [t.day, t.kind] })]);
