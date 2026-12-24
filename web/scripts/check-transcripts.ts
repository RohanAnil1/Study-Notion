/**
 * Checks that Gemini can turn real lectures into usable timed text.
 * Run with: npm run check:transcripts [audio|transcript|default]
 * Results are saved in .data/transcripts/ so the wording and times can be compared with the video.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { clock } from '../lib/study.ts';
import { transcribeYouTube, type Layers } from '../lib/transcripts/gemini.ts';
import { longestGap } from '../lib/transcripts/segments.ts';

const LECTURES = [
  { videoId: 'FblABqaKz_U', seconds: 180, name: 'short' },
  { videoId: '89cGQjB5R4M', seconds: 638, name: 'medium' },
  { videoId: 'Q4377DH5Jso', seconds: 3267, name: 'long' },
];

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error('GEMINI_API_KEY is empty. Copy .env.example to .env.local and add your key there.');
  process.exit(1);
}
const layers = (process.argv[2] ?? 'audio') as Layers;
const folder = new URL('../.data/transcripts/', import.meta.url);
mkdirSync(folder, { recursive: true });

await Promise.all(
  LECTURES.map(async ({ videoId, seconds, name }) => {
    const began = Date.now();
    try {
      const result = await transcribeYouTube({ videoId, seconds, apiKey, layers });
      const words = result.segments.reduce((n, s) => n + s.text.split(' ').length, 0);
      writeFileSync(
        new URL(`${name}-${layers}.txt`, folder),
        result.segments.map((s) => `${clock(s.start)}  ${s.text}`).join('\n'),
      );
      console.log(
        `${name} (${clock(seconds)}): ${result.segments.length} segments, ${words} words, ` +
          `longest gap ${longestGap(result.segments, seconds)}s, ` +
          `${result.inputTokens} tokens in, ${result.outputTokens} out, ${((Date.now() - began) / 1000).toFixed(0)}s`,
      );
    } catch (error) {
      console.log(`${name} (${clock(seconds)}): FAILED after ${((Date.now() - began) / 1000).toFixed(0)}s: ${String(error).slice(0, 400)}`);
      process.exitCode = 1;
    }
  }),
);
