import { expect, test } from '@playwright/test';
import { importBasics, shot, signIn } from './helpers';

test('the public home shows a real course and leads to sign in', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Finish the playlist you started');
  await expect(page.getByText('Lectures 32 to 36 fit.')).toBeVisible();
  await page.getByRole('radio', { name: '15 min' }).check();
  await expect(page.getByText('Lecture 32 fits.')).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/shots/public.png', fullPage: true });
  await page.getByRole('link', { name: 'Privacy' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy');
  await page.goto('/library');
  await expect(page).toHaveURL(/\/sign-in$/);
});

test('share a course, start it as someone else, review it, and protect it from deletion', async ({ page }) => {
  await signIn(page, 'Finished learner');
  await importBasics(page);
  await page.getByRole('heading', { name: 'Python basics' }).getByRole('link').click();
  await expect(page.getByText('Private to you.')).toBeVisible();
  const href = new URL(page.url()).pathname;
  await page.getByRole('link', { name: 'Edit course' }).click();
  await page.getByLabel('Course name').fill('Shared basics');
  await page.getByLabel('Category').selectOption('Maths');
  await page.getByRole('checkbox', { name: /Share this course/ }).check();
  await page.getByRole('button', { name: 'Save course' }).click();
  await expect(page.getByText('You share this in the library.')).toBeVisible();

  await page.context().clearCookies();
  await signIn(page, 'Returning learner');
  await page.getByRole('link', { name: 'Library' }).click();
  await page.getByLabel('Search courses and lectures').fill('execution time');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByRole('link', { name: 'Shared basics' })).toBeVisible();
  await shot(page, 'library');
  await page.getByRole('link', { name: 'Shared basics' }).click();
  await expect(page.getByText('Shared by Finished learner.')).toBeVisible();
  await expect(page.getByRole('link', { name: /^Lecture 1/ })).toHaveCount(0); // not started yet
  await page.getByRole('button', { name: 'Start this course' }).click();
  await expect(page.getByRole('link', { name: 'Play lecture 1' })).toBeVisible();

  await page.goto(href);
  await expect(page.getByRole('heading', { name: 'Reviews' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Play lecture 1' }).click();
  await page.getByRole('button', { name: 'Finish lecture 1' }).click();
  await expect(page.getByText('Finished.')).toBeVisible();
  await page.goto(href);
  await page.getByRole('radio', { name: '4' }).check();
  await page.getByLabel(/What should others know/).fill('Short and clear.');
  await page.getByRole('button', { name: 'Post review' }).click();
  await expect(page.getByText('Rated 4.0 of 5 by 1.')).toBeVisible();

  await page.getByLabel('Find where something was explained').fill('what does the return statement do');
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(page.getByRole('link', { name: /Lecture 1, 2:50/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/shots/course.png', fullPage: true });
  expect((await page.goto(`${href}/settings`))!.status()).toBe(404);
  await page.goto(`${href}/certificate`);
  await expect(page.getByText('You have 2 to go.')).toBeVisible();

  await page.context().clearCookies();
  await signIn(page, 'Finished learner');
  await page.goto(`${href}/settings`);
  await expect(page.getByText('1 other learner is studying this course')).toBeVisible();
  await page.goto('/import?link=PLunread0001');
  await page.getByRole('button', { name: 'Start studying' }).click();
  await page.getByRole('heading', { name: 'Python basics' }).getByRole('link').click();
  await page.getByRole('link', { name: 'Edit course' }).click();
  await page.getByRole('checkbox', { name: /Delete the course/ }).check();
  await page.getByRole('button', { name: 'Delete course' }).click();
  await expect(page).toHaveURL(/\/library$/);
});

test('a finished course has a certificate', async ({ page }) => {
  await signIn(page, 'Finished learner');
  await page.goto('/library');
  await page.getByRole('link', { name: 'Certificate' }).first().click();
  await expect(page.getByText('Finished learner watched every lecture of')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeVisible();
  await shot(page, 'certificate');
});

test('leave a course, and delete an account', async ({ page }) => {
  await signIn(page, 'You'); // no other test uses this learner
  await page.goto('/library');
  const count = await page.getByRole('region', { name: 'Your courses' }).getByRole('article').count();
  await page.getByRole('region', { name: 'Your courses' }).getByRole('heading', { level: 3 }).getByRole('link').first().click();
  await page.getByRole('button', { name: 'Take off my list' }).click();
  await expect(page.getByRole('region', { name: 'Your courses' }).getByRole('article')).toHaveCount(count - 1);

  await page.goto('/account');
  await page.getByLabel(/Type your email address/).fill('someone@else.test');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByText('Type your email address exactly')).toBeVisible();
  await page.getByLabel(/Type your email address/).fill('you@study-notion.test');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto('/library');
  await expect(page).toHaveURL(/\/sign-in$/);
});
