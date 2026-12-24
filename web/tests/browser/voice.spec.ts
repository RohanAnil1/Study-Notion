import { expect, test } from '@playwright/test';
import { importBasics, shot, signIn } from './helpers';

test('ask the tutor aloud', async ({ page }) => {
  await signIn(page, 'New learner');
  await importBasics(page);
  await page.getByRole('link', { name: 'Play lecture 1' }).click();
  const tutor = page.getByRole('tabpanel', { name: 'Tutor' });
  const talk = tutor.getByRole('button', { name: 'Hold to ask aloud' });
  await expect(talk).toBeVisible({ timeout: 15_000 });

  // Hold and let go
  await talk.hover();
  await page.mouse.down();
  await expect(tutor.getByText('Listening. Let go or press again to send.')).toBeVisible();
  await page.waitForTimeout(900);
  await shot(page, 'listening');
  await page.mouse.up();
  await expect(tutor.getByRole('log')).toContainText('It sends a result back to the caller.');
  await expect(tutor.getByRole('button', { name: 'Play from 0:45' })).toBeVisible();

  // Press once to start, again to stop, from the keyboard
  await expect(talk).toBeEnabled();
  await talk.press('Enter');
  await expect(tutor.getByText('Listening. Let go or press again to send.')).toBeVisible();
  await page.waitForTimeout(700);
  await page.keyboard.press('Enter');
  await expect(tutor.getByRole('article')).toHaveCount(2);
});

test('answer a quiz aloud, or by typing', async ({ page }) => {
  await signIn(page, 'New learner');
  await importBasics(page);
  await page.getByRole('link', { name: /^Lecture 2 Functions/ }).click();
  await page.getByRole('tab', { name: 'Practice' }).click({ timeout: 15_000 });
  const practice = page.getByRole('tabpanel', { name: 'Practice' });
  const make = practice.getByRole('button', { name: 'Make the quiz and cards' });
  const aloud = practice.getByRole('button', { name: 'Answer aloud instead' });
  await expect(make.or(aloud)).toBeVisible();
  if (await make.isVisible()) await make.click();
  await aloud.click();
  await expect(practice.getByText('Question 1 of 4')).toBeVisible();

  const talk = practice.getByRole('button', { name: 'Answer aloud' });
  await talk.click(); // a quick press starts it
  const stop = practice.getByRole('button', { name: 'Stop and send' });
  await expect(stop).toBeVisible();
  await page.waitForTimeout(700);
  await stop.click();
  await expect(practice.getByText('You said: “It sends a result back to the caller.”')).toBeVisible();
  await expect(practice.getByText('Right', { exact: true })).toBeVisible();
  await expect(practice.getByRole('button', { name: /^Rewatch/ })).toBeVisible();
  await shot(page, 'spoken-quiz');

  await practice.getByRole('button', { name: 'Next question' }).click();
  await practice.getByLabel('Your answer').fill('my typed answer');
  await practice.getByLabel('Your answer').press('Enter');
  await expect(practice.getByText('You said: “my typed answer”')).toBeVisible();

  // A daily limit is news, not a fault: no red, and a way on
  await page.route('**/api/spoken-answer', (route) => route.fulfill({ status: 429, json: { message: 'You’ve used today’s spoken answers.' } }));
  await practice.getByRole('button', { name: 'Next question' }).click();
  await practice.getByLabel('Your answer').fill('one more');
  await practice.getByLabel('Your answer').press('Enter');
  await expect(practice.getByRole('alert')).toHaveText('You’ve used today’s spoken answers.');
  await expect(practice.getByRole('alert')).toHaveClass('notice');
  await practice.getByRole('button', { name: 'Back to the saved quiz' }).click();
  await expect(practice.getByRole('button', { name: /^Start the quiz/ })).toBeVisible();
});

test('a blocked microphone is explained, and typing still works', async ({ browser }) => {
  const context = await browser.newContext({ permissions: [], baseURL: 'http://localhost:3100' });
  const page = await context.newPage();
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
  await signIn(page, 'New learner');
  await importBasics(page);
  await page.getByRole('link', { name: 'Play lecture 1' }).click();
  const tutor = page.getByRole('tabpanel', { name: 'Tutor' });
  await tutor.getByRole('button', { name: 'Hold to ask aloud' }).click({ timeout: 15_000 });
  await expect(tutor.getByRole('alert')).toContainText('The microphone is blocked');
  await expect(tutor.getByLabel('Your question')).toBeEnabled();
  await context.close();
});

test('a silent recording is not sent', async ({ page }) => {
  // A microphone that is on but muted
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
  });
  let sent = 0;
  page.on('request', (request) => { if (request.url().endsWith('/api/speech')) sent++; });
  await signIn(page, 'New learner');
  await importBasics(page);
  await page.getByRole('link', { name: 'Play lecture 1' }).click();
  const tutor = page.getByRole('tabpanel', { name: 'Tutor' });
  const talk = tutor.getByRole('button', { name: 'Hold to ask aloud' });
  await talk.click({ timeout: 15_000 });
  await expect(tutor.getByText('Listening. Let go or press again to send.')).toBeVisible();
  await page.waitForTimeout(700);
  await tutor.getByRole('button', { name: 'Stop and send' }).click();
  await expect(tutor.getByRole('alert')).toContainText('Nothing was heard');
  expect(sent).toBe(0);
});
