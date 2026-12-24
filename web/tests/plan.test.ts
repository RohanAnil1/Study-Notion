import { expect, test } from 'vitest';
import { dateText, finishDate, today } from '../lib/plan.ts';

const HOUR = 3600;
const wednesday = '2026-12-23';

test('counts today when it is a study day', () => {
  expect(finishDate(HOUR, { days: [3], minutes: 60 }, wednesday)).toBe('2026-12-23');
  expect(finishDate(HOUR + 1, { days: [3], minutes: 60 }, wednesday)).toBe('2026-12-30');
});

test('waits for the next study day', () => {
  expect(finishDate(HOUR, { days: [1], minutes: 60 }, wednesday)).toBe('2026-12-28');
  expect(finishDate(3 * HOUR, { days: [1, 3, 5], minutes: 60 }, wednesday)).toBe('2026-12-28');
});

test('agrees with counting day by day over many weeks', () => {
  const plan = { days: [0, 2, 6], minutes: 45 };
  for (let hours = 1; hours < 60; hours += 3) {
    let left = Math.ceil((hours * 60) / 45);
    const day = new Date(`${wednesday}T00:00:00Z`);
    while (!(plan.days.includes(day.getUTCDay()) && --left === 0)) day.setUTCDate(day.getUTCDate() + 1);
    expect(finishDate(hours * HOUR, plan, wednesday)).toBe(day.toISOString().slice(0, 10));
  }
});

test('nothing left, or no days picked', () => {
  expect(finishDate(0, { days: [1], minutes: 60 }, wednesday)).toBeNull();
  expect(finishDate(HOUR, { days: [], minutes: 60 }, wednesday)).toBeNull();
});

test('text and time zones', () => {
  expect(dateText('2026-12-28', wednesday)).toBe('28 December');
  expect(dateText('2027-02-14', wednesday)).toBe('14 February 2027');
  expect(today('Asia/Kolkata', new Date('2026-12-22T23:00:00Z'))).toBe(wednesday);
});
