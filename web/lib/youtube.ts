import { z } from 'zod';
import { Problem } from './problem.ts';

const MAX_VIDEOS = 500;

export type PlaylistVideo = { id: string; title: string; description: string; seconds: number };
export type Playlist = {
  id: string;
  title: string;
  description: string;
  videos: PlaylistVideo[];
  /** Videos left out because they are private, removed, or not allowed to play on other sites. */
  skipped: number;
};

/** The playlist id from a YouTube link, or from the id itself. */
export function parsePlaylistId(input: string): string | null {
  const text = input.trim();
  let id: string | null = text;
  if (/[/.?]/.test(text)) {
    try {
      const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
      if (!/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i.test(url.hostname)) return null;
      id = url.searchParams.get('list');
    } catch {
      return null;
    }
  }
  return id && /^[\w-]{10,64}$/.test(id) ? id : null;
}

/** 'PT1H2M3S' -> 3723. Live streams and unknown lengths give 0. */
export function parseDuration(text: string): number {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(text);
  if (!match) return 0;
  const [days, hours, minutes, seconds] = match.slice(1).map((n) => Number(n ?? 0)) as [number, number, number, number];
  return ((days * 24 + hours) * 60 + minutes) * 60 + seconds;
}

const Lists = z.object({ items: z.array(z.object({ snippet: z.object({ title: z.string(), description: z.string().default('') }) })) });
const Items = z.object({
  nextPageToken: z.string().optional(),
  items: z.array(z.object({ contentDetails: z.object({ videoId: z.string() }) })),
});
const Videos = z.object({
  items: z.array(z.object({
    id: z.string(),
    snippet: z.object({ title: z.string(), description: z.string().default('') }),
    contentDetails: z.object({ duration: z.string().default('') }),
    status: z.object({ privacyStatus: z.string(), embeddable: z.boolean().default(true) }),
  })),
});

async function call<T>(path: string, params: Record<string, string>, shape: z.ZodType<T>): Promise<T> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Problem('Importing isn’t set up yet. Add YOUTUBE_API_KEY to the app’s settings.');
  const base = process.env.YOUTUBE_API_URL ?? 'https://www.googleapis.com/youtube/v3';
  const response = await fetch(`${base}/${path}?${new URLSearchParams(params)}`, {
    headers: { 'x-goog-api-key': key },
    signal: AbortSignal.timeout(15_000),
    cache: 'no-store',
  });
  if (response.status === 404) throw new Problem('YouTube can’t find that playlist. Check the link, and that the playlist isn’t private.');
  if (!response.ok) {
    const body = await response.text();
    if (/quotaExceeded|rateLimitExceeded/.test(body))
      throw new Problem('The app has reached YouTube’s daily limit. Importing works again tomorrow.');
    throw new Error(`YouTube ${path} answered ${response.status}: ${body.slice(0, 300)}`);
  }
  return shape.parse(await response.json());
}

/** Read a public or unlisted playlist: its title and every video that can be played here. */
export async function fetchPlaylist(playlistId: string): Promise<Playlist> {
  const { items: [list] } = await call('playlists', { part: 'snippet', id: playlistId }, Lists);
  if (!list) throw new Problem('YouTube can’t find that playlist. Check the link, and that the playlist isn’t private.');

  const ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const page = await call('playlistItems', {
      part: 'contentDetails', playlistId, maxResults: '50', ...(pageToken && { pageToken }),
    }, Items);
    ids.push(...page.items.map((i) => i.contentDetails.videoId));
    pageToken = page.nextPageToken;
  } while (pageToken && ids.length < MAX_VIDEOS);
  ids.splice(MAX_VIDEOS);

  const batches = Array.from({ length: Math.ceil(ids.length / 50) }, (_, i) => ids.slice(i * 50, i * 50 + 50));
  const pages = await Promise.all(
    batches.map((batch) => call('videos', { part: 'snippet,contentDetails,status', id: [...new Set(batch)].join(',') }, Videos)),
  );
  const found = new Map(pages.flatMap((p) => p.items).map((v) => [v.id, v]));
  const videos = [...new Set(ids)].flatMap((id) => {
    const v = found.get(id);
    if (!v || v.status.privacyStatus === 'private' || !v.status.embeddable) return [];
    return [{ id, title: v.snippet.title, description: v.snippet.description, seconds: parseDuration(v.contentDetails.duration) }];
  });
  if (!videos.length) throw new Problem('None of the videos in that playlist can be played here. They may be private or removed.');
  return { id: playlistId, title: list.snippet.title, description: list.snippet.description, videos, skipped: new Set(ids).size - videos.length };
}
