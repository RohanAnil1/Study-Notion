import { expect, test } from 'vitest';
import { cleanSegments, longestGap, parseStamp } from '../lib/transcripts/segments.ts';

test('parseStamp', () => {
  expect(['10:38', '1:02:05', '00:00', 'soon', '12', '1:-2'].map(parseStamp)).toEqual([638, 3725, 0, null, null, null]);
});

test('cleanSegments sorts, trims and drops what cannot be placed', () => {
  const raw = [{ at: '0:20', text: ' two\n words ' }, { at: '0:00', text: 'one' }, { at: 'x', text: 'lost' }, { at: '9:00', text: 'past the end' }, { at: '0:30', text: ' ' }];
  expect(cleanSegments(raw, { from: 0, to: 60 })).toEqual([{ start: 0, text: 'one' }, { start: 20, text: 'two words' }]);
});

test('clip times may count from the clip or from the video', () => {
  const clip = { from: 900, to: 1800 };
  expect(cleanSegments([{ at: '0:10', text: 'a' }, { at: '14:00', text: 'b' }], clip).map((s) => s.start)).toEqual([910, 1740]);
  expect(cleanSegments([{ at: '15:10', text: 'a' }, { at: '29:00', text: 'b' }], clip).map((s) => s.start)).toEqual([910, 1740]);
});

test('longestGap finds missing stretches, including the end', () => {
  expect(longestGap([{ start: 0, text: 'a' }, { start: 20, text: 'b' }], 100)).toBe(80);
  expect(longestGap([], 100)).toBe(100);
});
