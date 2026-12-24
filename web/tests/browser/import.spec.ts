import { expect, test } from '@playwright/test';
import { PLAYLIST, importBasics, shot, signIn } from './helpers';

test('import a playlist, leave one video out, and start it', async ({ page }) => {
  await signIn(page, 'New learner');
  await page.getByRole('link', { name: 'Import a playlist' }).first().click();
  await page.getByLabel('Playlist link').fill('https://www.youtube.com/watch?v=89cGQjB5R4M');
  await page.getByRole('button', { name: 'Show videos' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'playlist link' })).toBeVisible();

  await page.getByLabel('Playlist link').fill('https://www.youtube.com/playlist?list=PLmissing001');
  await page.getByRole('button', { name: 'Show videos' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'can’t find that playlist' })).toBeVisible();

  await page.getByLabel('Playlist link').fill(PLAYLIST);
  await page.getByRole('button', { name: 'Show videos' }).click();
  await expect(page.getByText('3 of 3 videos, 24 min')).toBeVisible();
  await expect(page.getByText('1 left out')).toBeVisible();
  await shot(page, 'import');
  await page.getByRole('checkbox', { name: /EXECUTION TIME/ }).uncheck();
  await expect(page.getByText('2 of 3 videos, 21 min')).toBeVisible();
  await page.getByLabel('Course name').fill('My basics');
  await page.getByRole('button', { name: 'Start studying' }).click();

  await expect(page.getByRole('heading', { level: 1 })).toContainText('Functions in Python are easy');
  await expect(page.getByText('You have watched 0 of 2 lectures')).toBeVisible();

  await page.goto(`/import?link=${encodeURIComponent(PLAYLIST)}`);
  await expect(page.getByText('You already have this playlist')).toBeVisible();
});

test('an imported course is private to its owner', async ({ page }) => {
  await signIn(page, 'Finished learner');
  await page.goto('/');
  await expect(page.getByText('My basics')).toHaveCount(0);
});

test('plan study days and see a finish date', async ({ page }) => {
  await signIn(page, 'Returning learner');
  await page.getByText('Finish date').click();
  await expect(page.getByText('You would finish on')).toBeVisible();
  for (const day of ['Monday', 'Wednesday', 'Friday']) await page.getByRole('checkbox', { name: day }).uncheck();
  await expect(page.getByText('Pick at least one day.')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Sunday' }).check();
  await page.getByLabel('Time each day').selectOption('120');
  const promise = await page.getByText('You would finish on').locator('b').innerText();
  await shot(page, 'plan');
  await page.getByRole('button', { name: 'Save days' }).click();
  await expect(page.locator('summary', { hasText: 'Finish date' })).toContainText(promise);
  await page.reload();
  await expect(page.locator('summary', { hasText: 'Finish date' })).toContainText(promise);
});

test('the video resumes where it stopped, and a link can jump to a moment', async ({ page }) => {
  await signIn(page, 'Returning learner');
  await importBasics(page);
  await page.getByRole('link', { name: 'Play lecture 1' }).click();
  await expect(page).toHaveURL(/\/lecture\/\d+/);
  const lecture = Number(page.url().split('/').at(-1));
  await expect(page.locator('#video iframe')).toBeVisible();

  const save = (data: object, headers = {}) => page.request.post('/api/position', { data, headers: { origin: 'http://localhost:3100', ...headers } });
  expect((await save({ lectureId: lecture, position: 95 })).status()).toBe(204);
  expect((await save({ lectureId: lecture, position: -1 })).status()).toBe(400);
  expect((await save({ lectureId: 999999, position: 5 })).status()).toBe(404);
  expect((await save({ lectureId: lecture, position: 5 }, { origin: 'https://evil.example' })).status()).toBe(403);

  await page.reload();
  await expect(page.getByText('Starts at 1:35')).toBeVisible();
  await expect(page.locator('#video iframe')).toHaveAttribute('src', /start=95/);

  // Finishing must not restart the video
  await page.locator('#video iframe').evaluate((f) => f.setAttribute('data-same', 'yes'));
  await page.getByRole('button', { name: 'Finish lecture 1' }).click();
  await expect(page.getByRole('link', { name: 'Play lecture 2' })).toBeVisible();
  await expect(page.locator('#video iframe')).toHaveAttribute('data-same', 'yes');

  await page.goto(`/lecture/${lecture}?t=40`);
  await expect(page.locator('#video iframe')).toHaveAttribute('src', /start=40/);
});
