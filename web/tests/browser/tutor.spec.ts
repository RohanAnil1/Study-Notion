import { expect, test } from '@playwright/test';
import { importBasics, shot, signIn } from './helpers';

test('ask the tutor and jump to the minute it cites', async ({ page }) => {
  await signIn(page, 'New learner');
  await importBasics(page);
  await page.getByRole('link', { name: 'Play lecture 1' }).click();
  const tutor = page.getByRole('tabpanel', { name: 'Tutor' });
  await expect(tutor.getByText('Ask about this lecture')).toBeVisible({ timeout: 15_000 }); // read automatically after importing
  const left = parseInt((await tutor.getByText(/\d left today/).innerText()), 10); // other tests may have asked already

  await tutor.getByLabel('Your question').fill('How do I define a function?');
  await page.keyboard.press('Enter');
  const log = tutor.getByRole('log');
  await expect(log.getByRole('button', { name: 'Play from 2:50' })).toBeVisible();
  await expect(log).toContainText('Not said here.'); // 9:59 is not in the lecture, so it was removed
  await expect(log).not.toContainText('9:59');
  await expect(log.getByRole('link')).toHaveCount(0); // the outside link became plain text
  await expect(tutor.getByText(`${left - 1} left today`)).toBeVisible();
  await shot(page, 'tutor');

  await log.getByRole('button', { name: 'Play from 0:45' }).click();
  await page.reload();
  await expect(log).toContainText('How do I define a function?');
  await expect(log.getByRole('button', { name: 'Play from 0:45' })).toBeVisible();

  await page.getByRole('tab', { name: 'Transcript' }).click();
  await page.getByLabel('Find words in this lecture').fill('parentheses');
  await expect(page.getByText('Found in 2 places')).toBeVisible();
  await shot(page, 'transcript');

  await page.getByRole('tab', { name: 'Transcript' }).press('Home');
  await expect(page.getByRole('tab', { name: 'Tutor' })).toBeFocused();
  await tutor.getByRole('button', { name: 'Clear' }).click();
  await expect(tutor.getByText('Ask about this lecture')).toBeVisible();
});

test('the tutor explains when the daily questions run out, and an own key lifts the limit', async ({ page }) => {
  await signIn(page, 'Finished learner');
  await importBasics(page);
  await page.getByRole('link', { name: 'Play lecture 1' }).click();
  const tutor = page.getByRole('tabpanel', { name: 'Tutor' });
  await expect(tutor.getByText('8 left today')).toBeVisible({ timeout: 15_000 });
  const lectureId = Number(page.url().split('/').at(-1));
  const ask = (data = {}, origin = 'http://localhost:3100') => page.request.post('/api/tutor', { headers: { origin }, data: { lectureId, question: 'Hi', time: 0, ...data } });
  expect((await ask({}, 'https://evil.example')).status()).toBe(403);
  expect((await ask({ lectureId: 1 })).status()).toBe(404);
  expect((await ask({ question: ' ' })).status()).toBe(400);
  for (let i = 0; i < 8; i++) expect((await ask()).status()).toBe(200);

  await tutor.getByLabel('Your question').fill('One more');
  await tutor.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(tutor.getByRole('alert')).toContainText('You’ve used today’s 8 tutor questions');
  await expect(tutor.getByText('Not sent: “One more”')).toBeVisible();
  await expect(tutor.getByLabel('Your question')).toHaveCount(0); // no more asking today
  await expect(tutor.getByText('left today')).toHaveCount(0);
  await shot(page, 'tutor-limit');

  await tutor.getByRole('link', { name: 'Add your own key' }).click();
  await expect(page.getByText('0 of 8 left')).toBeVisible();
  await page.getByLabel('Groq API key').fill('gsk_wrong_wrong_wrong_wrong');
  await page.getByRole('button', { name: 'Save Groq key' }).click();
  await expect(page.getByText('didn’t accept that key')).toBeVisible();
  await page.getByLabel('Groq API key').fill('gsk_a_good_key_for_tests_9876');
  await page.getByRole('button', { name: 'Save Groq key' }).click();
  await expect(page.getByText('Key ending 9876')).toBeVisible();
  expect(await page.content()).not.toContain('gsk_a_good_key');
  await shot(page, 'account');
  expect((await ask()).status()).toBe(200);
  await page.getByRole('button', { name: 'Remove Groq key' }).click();
  await expect(page.getByLabel('Groq API key')).toBeVisible();
});

test('a lecture Gemini cannot open works once its text is added by hand', async ({ page }) => {
  await signIn(page, 'New learner');
  await page.goto('/import?link=PLunread0001');
  await page.getByRole('button', { name: 'Start studying' }).click();
  await page.getByRole('link', { name: 'Play lecture 1' }).click();
  await expect(page.getByRole('heading', { name: 'This lecture couldn’t be read' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('can only read public videos')).toBeVisible();
  await page.getByRole('tab', { name: 'Practice' }).click();
  await expect(page.getByRole('tabpanel', { name: 'Practice' }).getByText('You can add it in the Tutor tab.')).toBeVisible();
  await page.getByRole('tab', { name: 'Tutor' }).click();

  await page.getByRole('textbox', { name: 'Transcript' }).fill('just words');
  await page.getByRole('button', { name: 'Save text' }).click();
  await expect(page.getByText('There are no times in that text')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Transcript' })).toHaveValue('just words');
  await shot(page, 'unread');
  await page.getByLabel('Or choose a file').setInputFiles({ name: 'talk.srt', mimeType: 'text/plain', buffer: Buffer.from('1\n00:00:05,000 --> 00:00:08,000\nWelcome to the talk\n\n2\n00:01:00,000 --> 00:01:04,000\nThank you') });
  await page.getByRole('button', { name: 'Save text' }).click();
  await expect(page.getByText('Ask about this lecture')).toBeVisible();
  await page.getByRole('tab', { name: 'Transcript' }).click();
  await expect(page.getByText('Only you see it.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play from 1:00' })).toBeVisible();
});
