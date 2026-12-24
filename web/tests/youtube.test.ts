import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fetchPlaylist, parseDuration, parsePlaylistId } from '../lib/youtube.ts';

test('parsePlaylistId', () => {
  const id = 'PLZPZq0r_RZOOkUQbat8LyQii36cJf2SWT';
  for (const link of [
    `https://www.youtube.com/playlist?list=${id}`, `youtube.com/watch?v=abc&list=${id}&index=2`, `https://youtu.be/abc?list=${id}`, ` ${id} `,
  ]) expect(parsePlaylistId(link)).toBe(id);
  for (const link of ['', 'hello', 'https://www.youtube.com/watch?v=89cGQjB5R4M', `https://evil.example/?list=${id}`, `https://youtube.com.evil.example/?list=${id}`, 'https://'])
    expect(parsePlaylistId(link)).toBeNull();
});

test('parseDuration', () => {
  expect(['PT10M38S', 'PT1H2M3S', 'PT54M', 'P1DT1S', 'P0D', ''].map(parseDuration)).toEqual([638, 3723, 3240, 86401, 0, 0]);
});

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const good = (id: string, extra = {}) => ({
  id, snippet: { title: `Video ${id}`, description: '' }, contentDetails: { duration: 'PT1M' }, status: { privacyStatus: 'public', embeddable: true, ...extra },
});

beforeEach(() => vi.stubEnv('YOUTUBE_API_KEY', 'test-key'));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

test('reads every page, keeps the order, and leaves out what cannot play', async () => {
  const ids = Array.from({ length: 60 }, (_, i) => `v${i}`);
  const seen: string[] = [];
  vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
    const url = new URL(input);
    seen.push(url.toString() + JSON.stringify(init.headers));
    const what = url.pathname.split('/').at(-1);
    if (what === 'playlists') return reply({ items: [{ snippet: { title: 'My list' } }] });
    if (what === 'playlistItems') {
      const second = url.searchParams.get('pageToken') === 'next';
      return reply({ nextPageToken: second ? undefined : 'next', items: (second ? ids.slice(50) : ids.slice(0, 50)).map((videoId) => ({ contentDetails: { videoId } })) });
    }
    const asked = url.searchParams.get('id')!.split(',');
    return reply({ items: asked.filter((id) => id !== 'v3').map((id) => good(id, id === 'v4' ? { privacyStatus: 'private' } : id === 'v5' ? { embeddable: false } : {})).reverse() });
  });
  const list = await fetchPlaylist('PL0123456789');
  expect(list.videos).toHaveLength(57);
  expect(list.skipped).toBe(3);
  expect(list.videos.slice(0, 4).map((v) => v.id)).toEqual(['v0', 'v1', 'v2', 'v6']);
  expect(list.videos[0]).toMatchObject({ title: 'Video v0', seconds: 60 });
  expect(seen.filter((s) => s.split('{')[0]!.includes('test-key'))).toEqual([]); // the key is never in an address
});

test('problems are explained', async () => {
  vi.stubGlobal('fetch', async () => reply({ items: [] }));
  await expect(fetchPlaylist('PL0123456789')).rejects.toThrow('can’t find that playlist');
  vi.stubGlobal('fetch', async () => reply({ error: { errors: [{ reason: 'quotaExceeded' }] } }, 403));
  await expect(fetchPlaylist('PL0123456789')).rejects.toThrow('daily limit');
  vi.stubEnv('YOUTUBE_API_KEY', '');
  await expect(fetchPlaylist('PL0123456789')).rejects.toThrow('isn’t set up');
});
