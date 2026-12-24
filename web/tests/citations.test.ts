import { expect, test } from 'vitest';
import { plainCharacters } from '../lib/ai/models.ts';
import { CitationFilter, passageAt } from '../lib/tutor/citations.ts';

const here = { lectureId: 32, number: 32, segments: [{ start: 0, text: 'a' }, { start: 21, text: 'b' }, { start: 45, text: 'c' }, { start: 400, text: 'd' }] };
const others = [{ lectureId: 7, number: 12, segments: [{ start: 220, text: 'x' }] }];

/** Every way of splitting the text must give the same result. */
function run(text: string): string {
  const results = [1, 2, 3, 7, 1000].map((size) => {
    const filter = new CitationFilter(here, others);
    let out = '';
    for (let i = 0; i < text.length; i += size) out += filter.push(text.slice(i, i + size));
    return out + filter.end();
  });
  expect(new Set(results).size).toBe(1);
  return results[0]!;
}

test('real moments become links, snapped to the start of the passage', () => {
  expect(run('Use def [0:45].')).toBe('Use def [0:45](#t=45).');
  expect(run('Use def [0:50].')).toBe('Use def [0:45](#t=45).');
  expect(run('[0:21] first')).toBe('[0:21](#t=21) first');
  expect(run('Both [0:21, 0:45] and [0:21-0:44].')).toBe('Both [0:21](#t=21) [0:45](#t=45) and [0:21](#t=21).');
  expect(run('Earlier [#12 3:40], here [#32 0:21].')).toBe('Earlier [lecture 12, 3:40](/lecture/7?t=220), here [0:21](#t=21).');
});

test('moments the tutor was not shown are removed cleanly', () => {
  expect(run('Not said [9:59]. Next')).toBe('Not said. Next');
  expect(run('In the gap [5:00] too')).toBe('In the gap too');
  expect(run('No such lecture [#99 1:00].')).toBe('No such lecture.');
});

test('code is never taken for a time', () => {
  expect(run('Write `name[0:21]` or name[0:21] [0:21]')).toBe('Write `name[0:21]` or name[0:21] [0:21](#t=21)');
  expect(run('```python\nx = [0:21]\ny = a[0:45]\n```\nSee [0:45]')).toBe('```python\nx = [0:21]\ny = a[0:45]\n```\nSee [0:45](#t=45)');
  expect(run('``a ` [0:21]`` [0:21]')).toBe('``a ` [0:21]`` [0:21](#t=21)');
});

test('other brackets and unfinished text pass through', () => {
  const same = ['A list [1, 2, 3] and [x](https://a.example)', 'cut off [0:4', 'line [0:\n45]', '  spaced   out  ', `[${'long '.repeat(12)}] ok`, 'ends in `code`'];
  for (const text of same) expect(run(text)).toBe(text);
});

test('passageAt', () => {
  expect(passageAt(here.segments, 30)?.start).toBe(21);
  expect(passageAt(here.segments, 200)).toBeNull(); // a gap in what was shown
  expect(passageAt([], 5)).toBeNull();
});

test('special spaces and hyphens become ordinary ones, so times still link and code still runs', () => {
  expect(run(plainCharacters('adds\u202f1\u00a0and\u20092 [0:21\u20110:44]\u200b.'))).toBe('adds 1 and 2 [0:21](#t=21).');
  expect(plainCharacters('`x\u202f=\u00a01` – “fine” — ok')).toBe('`x = 1` – “fine” — ok');
});
