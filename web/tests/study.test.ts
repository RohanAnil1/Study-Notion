import { describe, expect, test } from 'vitest';
import {
  clock, daysAgo, describeSitting, hourRows, hoursText, nextItem, sitting, tidyTitle, type Item,
} from '../lib/study.ts';

const course = (minutes: number[], watched: number[] = []): Item[] =>
  minutes.map((m, i) => ({
    id: 101 + i, number: i + 1, title: `Lecture ${i + 1}`, seconds: Math.round(m * 60), watched: watched.includes(i + 1),
  }));
const numbers = (items: Item[]) => items.map((i) => i.number);

describe('nextItem', () => {
  test('a new course starts at one', () => expect(nextItem(course([5, 5, 5]))?.number).toBe(1));
  test('follows the last watched', () => expect(nextItem(course([5, 5, 5], [1, 2]), 102)?.number).toBe(3));
  test('out of order continues from there', () => expect(nextItem(course([5, 5, 5, 5, 5], [3]), 103)?.number).toBe(4));
  test('goes back for skipped lectures at the end', () => expect(nextItem(course([5, 5, 5], [1, 3]), 103)?.number).toBe(2));
  test('finished and empty', () => {
    expect(nextItem(course([5, 5], [1, 2]), 102)).toBeNull();
    expect(nextItem([])).toBeNull();
  });
});

describe('sitting', () => {
  const from = (items: Item[], minutes: number) => numbers(sitting(items, items[0]!, minutes));
  test('takes what fits', () => expect(from(course([10, 20, 15, 1]), 45)).toEqual([1, 2, 3]));
  test('an exact fit counts', () => expect(from(course([15, 15, 1]), 30)).toEqual([1, 2]));
  test('does not jump over a long lecture', () => expect(from(course([10, 50, 5]), 30)).toEqual([1]));
  test('skips watched', () => expect(from(course([10, 10, 10], [2]), 30)).toEqual([1, 3]));
  test('too long or unknown gives nothing', () => {
    expect(from(course([54, 5]), 45)).toEqual([]);
    expect(from(course([0, 5]), 45)).toEqual([]);
  });
});

describe('describeSitting', () => {
  const say = (items: Item[], minutes: number) => {
    const fit = describeSitting(items, items.find((i) => !i.watched)!, minutes);
    return `${fit.headline} ${fit.detail}`;
  };
  test('wording', () => {
    expect(say(course([5, 10, 10, 30], [1]), 30)).toBe('Lectures 2 to 3 fit. That is 20:00 of video and takes you to 3 of 4.');
    expect(say(course([5, 10]), 15)).toBe('Lectures 1 to 2 fit. That is 15:00 of video and finishes the course.');
    expect(say(course([54, 10]), 45)).toBe('Lecture 1 is longer than that. It runs 54:00. Watch part of it now, and it picks up where you stop.');
    expect(say(course([0, 10]), 45)).toContain('no listed length');
  });
  test('gap in numbers', () => {
    const items = course([5, 5, 5, 30], [2]);
    expect(describeSitting(items, items[0]!, 15).headline).toBe('2 lectures fit, from 1 to 3.');
  });
});

describe('hourRows', () => {
  test('splits across the hour', () => {
    const rows = hourRows(course([50, 20]));
    expect(rows.map((r) => r.length)).toEqual([2, 1]);
    expect(rows[0]![1]!.width + rows[1]![0]!.width).toBeCloseTo((20 / 60) * 100);
    expect(rows.flat().map((p) => p.starts)).toEqual([true, true, false]);
  });
  test('no empty row when the hour is exact', () => expect(hourRows(course([30, 30]))).toHaveLength(1));
  test('a lecture longer than an hour', () => expect(hourRows(course([150]))).toHaveLength(3));
  test('no row is overfull', () => {
    const minutes = Array.from({ length: 30 }, () => [7, 0, 13, 54]).flat();
    for (const row of hourRows(course(minutes)))
      expect(row.reduce((sum, p) => sum + p.width, 0)).toBeLessThanOrEqual(100.0001);
  });
});

describe('text', () => {
  test('clock', () => expect([638, 3725, 59, 0].map(clock)).toEqual(['10:38', '1:02:05', '0:59', '0:00']));
  test('hoursText', () => expect([36603, 3600, 61, 0].map(hoursText)).toEqual(['10 h 11 min', '1 h', '2 min', '0 min']));
  test('tidyTitle', () => {
    expect(tidyTitle('Functions in Python are easy 📞')).toBe('Functions in Python are easy');
    expect(tidyTitle('Create a weather app with Python! ☀️')).toBe('Create a weather app with Python!');
    expect(tidyTitle('String methods in Python are easy! 〰️')).toBe('String methods in Python are easy!');
    expect(tidyTitle('Python in 2025')).toBe('Python in 2025');
    expect(tidyTitle('Learn C++')).toBe('Learn C++');
    expect(tidyTitle('📞')).toBe('📞');
  });
  test('daysAgo follows the calendar, not 24-hour blocks', () => {
    const now = new Date('2026-12-23T01:00:00Z');
    expect(daysAgo(new Date('2026-12-22T23:00:00Z'), now)).toBe('yesterday');
    expect(daysAgo(new Date('2026-12-22T23:00:00Z'), now, 'Asia/Kolkata')).toBe('today');
    expect(daysAgo(new Date('2026-12-19T12:00:00Z'), now)).toBe('4 days ago');
  });
  test('a long gap is a plain date', () => {
    const now = new Date('2026-12-23T01:00:00Z');
    expect(daysAgo(new Date('2026-07-17T11:00:00Z'), now)).toBe('17 July');
    expect(daysAgo(new Date('2025-07-17T11:00:00Z'), now)).toBe('17 July 2025');
  });
});
