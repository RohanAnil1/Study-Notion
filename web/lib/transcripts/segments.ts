/** Timestamped lecture text. `start` is seconds from the beginning of the video. */
export type Segment = { start: number; text: string };

/** '1:02:05' -> 3725, '10:38' -> 638. Returns null for anything else. */
export function parseStamp(stamp: string): number | null {
  const parts = stamp.trim().split(':').map(Number);
  if (parts.length < 2 || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  return Math.floor(parts.reduce((total, n) => total * 60 + n, 0));
}

/**
 * Turn a model's reply for one clip into clean segments.
 * A clip's times may count from the clip or from the whole video, so both are accepted.
 */
export function cleanSegments(
  raw: { at: string; text: string }[],
  clip: { from: number; to: number },
): Segment[] {
  const parsed = raw
    .map(({ at, text }) => ({ start: parseStamp(at), text: text.replace(/\s+/g, ' ').trim() }))
    .filter((s): s is Segment => s.start !== null && s.text !== '');
  const countsFromClip = clip.from > 0 && parsed.every((s) => s.start < clip.from);
  return parsed
    .map((s) => (countsFromClip ? { ...s, start: s.start + clip.from } : s))
    .filter((s) => s.start >= clip.from - 5 && s.start <= clip.to + 5)
    .sort((a, b) => a.start - b.start);
}

/** Longest stretch, in seconds, with no text. A large value means part of the lecture is missing. */
export function longestGap(segments: Segment[], seconds: number): number {
  const marks = [0, ...segments.map((s) => s.start), seconds];
  return Math.max(...marks.slice(1).map((mark, i) => mark - marks[i]!));
}
