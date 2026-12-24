import { and, eq, sql } from 'drizzle-orm';
import { spend } from './ai/usage.ts';
import { getDb } from './db/index.ts';
import { course, enrollment, lecture, video } from './db/schema.ts';
import { Problem } from './problem.ts';
import { fetchPlaylist, type Playlist } from './youtube.ts';

/** Read a playlist for this learner, within their daily number of imports. */
export async function previewPlaylist(userId: string, playlistId: string): Promise<Playlist> {
  if ((await spend(userId, 'import')) !== 'ok')
    throw new Problem('That’s as many playlists as you can look up in one day. Try again tomorrow.');
  return fetchPlaylist(playlistId);
}

/** The learner's own course made from this playlist, if they already have one. */
export async function findImported(userId: string, playlistId: string) {
  const db = await getDb();
  const [found] = await db
    .select({ id: course.id, title: course.title })
    .from(course)
    .where(and(eq(course.ownerId, userId), eq(course.playlistId, playlistId)))
    .limit(1);
  return found ?? null;
}

/** Make a private course from the chosen videos and start it. Returns the new course's id. */
export async function createCourse(userId: string, playlist: Playlist, title: string, chosen: string[]): Promise<number> {
  const wanted = new Set(chosen);
  const videos = playlist.videos.filter((v) => wanted.has(v.id));
  if (!videos.length) throw new Problem('Choose at least one video.');

  const db = await getDb();
  return db.transaction(async (tx) => {
    const [made] = await tx
      .insert(course)
      .values({ ownerId: userId, title: title.trim().slice(0, 200) || playlist.title, description: playlist.description.slice(0, 5000), playlistId: playlist.id })
      .returning({ id: course.id });
    await tx
      .insert(video)
      .values(videos.map((v) => ({ id: v.id, seconds: v.seconds })))
      .onConflictDoUpdate({ target: video.id, set: { seconds: sql`excluded.seconds` } });
    await tx.insert(lecture).values(videos.map((v, i) => ({
      courseId: made!.id, videoId: v.id, number: i + 1, title: v.title.slice(0, 300), description: v.description.slice(0, 5000),
    })));
    await tx.insert(enrollment).values({ userId, courseId: made!.id });
    return made!.id;
  });
}
