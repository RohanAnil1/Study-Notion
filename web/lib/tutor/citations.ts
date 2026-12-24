import { parseStamp, type Segment } from '../transcripts/segments.ts';
import { clock } from '../study.ts';

/** A lecture the tutor was shown, and the passages from it. */
export type Source = { lectureId: number; number: number; segments: Segment[] };

const LONGEST = 40; // characters a citation could take, such as "[#12 1:02:05]"

/** The passage being spoken at this moment, if the tutor was shown it. */
export function passageAt(segments: Segment[], seconds: number): Segment | null {
  const index = segments.findLastIndex((s) => s.start <= seconds + 1);
  const passage = segments[index];
  if (!passage) return null;
  const end = Math.min(segments[index + 1]?.start ?? Infinity, passage.start + 60);
  return seconds <= end ? passage : null;
}

/**
 * Turns the tutor's "[12:34]" into a link to that moment, and removes any that point at something it was not shown.
 * Works on text as it streams in. Code is left alone, so a Python slice like name[0:3] is never taken for a time.
 */
export class CitationFilter {
  private readonly here: Source;
  private readonly others: Source[];
  private held = ''; // text that might turn out to be a citation
  private space = ''; // whitespace before it, dropped along with a removed citation
  private ticks = ''; // a run of backticks still being read
  private code = ''; // the backticks that opened the current code, if any
  private last = ''; // the last character sent

  constructor(here: Source, others: Source[] = []) {
    this.here = here;
    this.others = others;
  }

  push(chunk: string): string {
    let out = '';
    for (const char of chunk) out += this.next(char);
    if (out) this.last = out.at(-1)!;
    return out;
  }

  end(): string {
    const rest = this.space + this.held + this.ticks;
    this.space = this.held = this.ticks = '';
    return rest;
  }

  private next(char: string): string {
    if (char === '`' && !this.held) {
      this.ticks += char;
      return '';
    }
    let out = '';
    if (this.ticks) {
      if (!this.code) this.code = this.ticks;
      else if (this.code === this.ticks) this.code = '';
      out = this.space + this.ticks;
      this.space = this.ticks = '';
      this.last = '`';
    }
    if (this.code) return out + char;

    if (this.held) {
      this.held += char;
      if (char === ']') return out + this.close();
      return this.held.length > LONGEST || char === '\n' ? out + this.end() : out;
    }
    const before = this.space ? ' ' : (out.at(-1) ?? this.last);
    if (char === '[' && !/[\w)\]]/.test(before)) {
      this.held = char;
      return out;
    }
    if (char === ' ') {
      this.space += char;
      return out;
    }
    out += this.space + char;
    this.space = '';
    this.last = char;
    return out;
  }

  private close(): string {
    const inside = this.held.slice(1, -1);
    const parts = inside.split(/[,;]/).map((p) => /^\s*(?:#(\d+)\s+)?((?:\d+:)?\d+:\d{2})(?:\s*[-–]\s*[\d:]+)?\s*$/.exec(p));
    if (parts.some((p) => !p)) return this.end(); // ordinary brackets
    const links = parts.flatMap((p) => this.link(p![1], p![2]!));
    const out = links.length ? this.space + links.join(' ') : '';
    this.space = this.held = '';
    if (out) this.last = ')';
    return out;
  }

  private link(number: string | undefined, stamp: string): string[] {
    const source = !number || Number(number) === this.here.number ? this.here : this.others.find((s) => s.number === Number(number));
    const passage = source && passageAt(source.segments, parseStamp(stamp) ?? -1);
    if (!passage) return [];
    return source === this.here
      ? [`[${clock(passage.start)}](#t=${passage.start})`]
      : [`[lecture ${source.number}, ${clock(passage.start)}](/lecture/${source.lectureId}?t=${passage.start})`];
  }
}
