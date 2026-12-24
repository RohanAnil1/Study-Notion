/** Recording formats browsers produce and Groq accepts, best first. */
export const FORMATS = [
  { mime: 'audio/webm', extension: 'webm' },
  { mime: 'audio/mp4', extension: 'mp4' },
  { mime: 'audio/ogg', extension: 'ogg' },
] as const;

export const MAX_SECONDS = 60;
export const MAX_BYTES = 3_500_000; // Vercel accepts requests up to 4.5 MB

/** The recording in a submitted form, or null if it isn't a usable one. */
export function readRecording(value: FormDataEntryValue | null): File | null {
  if (!(value instanceof File) || value.size < 500 || value.size > MAX_BYTES) return null;
  const format = FORMATS.find((f) => value.type.startsWith(f.mime));
  return format ? new File([value], `speech.${format.extension}`, { type: format.mime }) : null;
}

const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const FILLERS = new Set(['', 'you', 'thank you', 'thanks for watching', 'thank you for watching']);

/**
 * What was really said, or '' for nothing. Given silence, Whisper answers with a stock phrase or repeats the hint
 * it was sent, and neither may be taken for a question or an answer.
 */
export function reallySaid(text: string, hint: string): string {
  const said = plain(text);
  const repeatsHint = said === plain(hint) || (said.split(' ').length > 2 && plain(hint).startsWith(`${said} `));
  return FILLERS.has(said) || repeatsHint ? '' : text.trim();
}

/** An answer as it should be read aloud: no times, links, formatting or code. */
export function speakable(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?(```|$)/g, ' The code is on the screen. ')
    .replace(/\s*\[[^\]]*\]\((?:#t=|\/lecture\/)[^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(?:[-*+]|\d+\.|#+|>)\s+/gm, '')
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,;:!?])/g, '$1')
    .trim();
}

/** Split into pieces short enough that browsers don't cut the voice off part way. */
export function sentences(text: string, longest = 200): string[] {
  const pieces: string[] = [];
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    let rest = sentence.trim();
    while (rest.length > longest) {
      const at = rest.lastIndexOf(' ', longest);
      pieces.push(rest.slice(0, at > 0 ? at : longest));
      rest = rest.slice(at > 0 ? at + 1 : longest);
    }
    const last = pieces.at(-1);
    if (last && last.length + rest.length < longest) pieces[pieces.length - 1] = `${last} ${rest}`;
    else if (rest) pieces.push(rest);
  }
  return pieces;
}
