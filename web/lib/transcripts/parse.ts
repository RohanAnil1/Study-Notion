import { parseStamp, type Segment } from './segments.ts';

const RANGE = /^((?:\d+:)?\d+:\d+)[.,]?\d*\s*-->/; // .srt and .vtt
const LEADING = /^\[?((?:\d+:)?\d{1,2}:\d{2})\]?\s*(.*)$/; // "0:21" on its own line, or "0:21 words"
const SPOKEN_TIME = /^\d+ (?:seconds?|minutes?|hours?)\b[\d\s,a-z]*$/i; // YouTube adds "1 minute, 5 seconds" for screen readers

/** Read a caption file, or the text copied from YouTube's transcript panel. Returns nothing if there are no times in it. */
export function parseTranscript(input: string): Segment[] {
  const found: Segment[] = [];
  for (const raw of input.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.replace(/<[^>]*>/g, '').trim();
    const range = RANGE.exec(line);
    const leading = range ? null : LEADING.exec(line);
    const stamp = range?.[1] ?? leading?.[1];
    const start = stamp ? parseStamp(stamp) : null;
    if (start !== null) {
      found.push({ start, text: leading?.[2] ?? '' });
      continue;
    }
    const last = found.at(-1);
    if (!last || !line || /^\d+$/.test(line) || SPOKEN_TIME.test(line)) continue;
    last.text = `${last.text} ${line}`.trim();
  }
  return joinShort(found.filter((s) => s.text).sort((a, b) => a.start - b.start));
}

/** Join captions of a few words each into passages of about 20 seconds. */
export function joinShort(segments: Segment[], span = 20): Segment[] {
  const joined: Segment[] = [];
  for (const { start, text } of segments) {
    const last = joined.at(-1);
    if (last && (start === last.start || (start - last.start < span && last.text.length < 400))) last.text += ` ${text}`;
    else joined.push({ start, text });
  }
  return joined;
}
