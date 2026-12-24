import { expect, test } from 'vitest';
import { joinShort, parseTranscript } from '../lib/transcripts/parse.ts';

test('text copied from YouTube', () => {
  expect(parseTranscript('Transcript\n0:00\nhey everybody\n0:21\n21 seconds\na function is\n1:05\n1 minute, 5 seconds\nthe end'))
    .toEqual([{ start: 0, text: 'hey everybody' }, { start: 21, text: 'a function is' }, { start: 65, text: 'the end' }]);
  expect(parseTranscript('0:00 hey\n[1:02:05] later')).toEqual([{ start: 0, text: 'hey' }, { start: 3725, text: 'later' }]);
});

test('.srt and .vtt files', () => {
  const srt = '\uFEFF1\r\n00:00:00,500 --> 00:00:04,000\r\nHey <i>everybody</i>\r\n\r\n2\r\n00:00:30,000 --> 00:00:33,000\r\nA function\r\nis code\r\n';
  expect(parseTranscript(srt)).toEqual([{ start: 0, text: 'Hey everybody' }, { start: 30, text: 'A function is code' }]);
  expect(parseTranscript('WEBVTT\n\n00:01.000 --> 00:02.000 align:start\n<c>Hello</c>')).toEqual([{ start: 1, text: 'Hello' }]);
});

test('text without times gives nothing', () => expect(parseTranscript('just some words\nand more')).toEqual([]));

test('short captions are joined into passages', () => {
  const captions = Array.from({ length: 20 }, (_, i) => ({ start: i * 4, text: `w${i}` }));
  const joined = joinShort(captions);
  expect(joined.map((s) => s.start)).toEqual([0, 20, 40, 60]);
  expect(joined.map((s) => s.text).join(' ')).toBe(captions.map((s) => s.text).join(' '));
});
