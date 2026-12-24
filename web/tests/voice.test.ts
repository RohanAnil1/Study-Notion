import { expect, test } from 'vitest';
import { readRecording, reallySaid, sentences, speakable } from '../lib/voice/audio.ts';

test('answers are read without times, links, formatting or code', () => {
  expect(speakable('You define it with `def` [0:45](#t=45).\n\nSee **lecture** [lecture 7, 3:40](/lecture/9?t=220).')).toBe('You define it with def. See lecture.');
  expect(speakable('Like this:\n```python\ndef f(): pass\n```\n- one\n- two')).toBe('Like this: The code is on the screen. one two');
  expect(speakable('```\nunfinished')).toBe('The code is on the screen.');
});

test('long text is split without losing words', () => {
  const text = `Short one. ${'word '.repeat(120)}end. Is it 3.5? Yes!`;
  const pieces = sentences(text);
  expect(pieces.every((p) => p.length <= 200)).toBe(true);
  expect(pieces.join(' ').split(/\s+/)).toEqual(text.split(/\s+/));
  expect(sentences('')).toEqual([]);
});

test('only usable recordings are accepted', () => {
  const file = (type: string, size = 2000) => new File([new Uint8Array(size)], 'x', { type });
  expect(readRecording(file('audio/webm;codecs=opus'))).toMatchObject({ name: 'speech.webm', type: 'audio/webm' });
  expect(readRecording(file('audio/mp4'))?.name).toBe('speech.mp4');
  expect(readRecording(file('text/html'))).toBeNull();
  expect(readRecording(file('audio/webm', 100))).toBeNull();
  expect(readRecording(file('audio/webm', 4_000_000))).toBeNull();
  expect(readRecording('text')).toBeNull();
  expect(readRecording(null)).toBeNull();
});

test('what Whisper makes of silence is not taken for speech', () => {
  const hint = 'A question about: How to measure EXECUTION TIME in Python';
  for (const made of [' Thank you.', ' you', ' ...', '', 'A question about', 'A question about: How to measure execution time in Python.']) {
    expect(reallySaid(made, hint), made).toBe('');
  }
  expect(reallySaid(' How do I measure how long my code takes to run?', hint)).toBe('How do I measure how long my code takes to run?');
  expect(reallySaid(' Yes.', 'What does return do?')).toBe('Yes.');
  expect(reallySaid('What', 'What does return do?')).toBe('What');
});
