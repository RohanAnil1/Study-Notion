import { expect, test } from '@playwright/test';
import { importBasics, shot, signIn } from './helpers';

test('make a quiz, take it, review the cards and see what you know', async ({ page }) => {
  await signIn(page, 'New learner');
  await importBasics(page);
  await page.getByRole('link', { name: /^Lecture 3 Learn Python VARIABLES/ }).click(); // no other test finishes this one
  await expect(page.getByRole('tab', { name: 'Practice' })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('tab', { name: 'Practice' }).click();
  const practice = page.getByRole('tabpanel', { name: 'Practice' });
  await practice.getByRole('button', { name: 'Make the quiz and cards' }).click();
  await expect(practice.getByText('A function is a reusable block of code.')).toBeVisible();
  await practice.getByRole('button', { name: 'Start the quiz (4 questions)' }).click();

  // First question wrong, the rest right
  const right: Record<string, string> = {
    'Which keyword defines a function in Python?': 'def', 'How do you run a function?': 'Type its name and parentheses',
    'What does return do?': 'Sends a result back', 'What must match each argument?': 'A parameter',
  };
  for (let i = 0; i < 4; i++) {
    const prompt = await practice.getByRole('heading', { level: 2 }).innerText();
    const options = practice.getByRole('list').getByRole('button');
    await expect(options).toHaveCount(4);
    if (i === 0) {
      await options.filter({ hasNotText: new RegExp(`^\\d${right[prompt]}$`) }).first().click();
      await expect(practice.getByText('Not quite.')).toBeVisible();
      await expect(practice.getByRole('button', { name: /^Rewatch/ })).toBeVisible();
      await shot(page, 'quiz-wrong');
      await practice.getByRole('button', { name: 'Next question' }).click();
    } else {
      await options.filter({ hasText: right[prompt]! }).click();
      await expect(practice.getByText('Right.', { exact: true })).toBeVisible();
      await page.keyboard.press('Enter'); // focus is already on the next step
    }
  }
  await expect(practice.getByRole('heading', { name: '3 of 4 right' })).toBeVisible();
  await expect(practice.getByRole('listitem')).toHaveCount(1);

  await page.goto('/review');
  await expect(page.getByText('None are due.')).toBeVisible();
  await page.goBack();
  await page.getByRole('button', { name: 'Finish lecture 3' }).click();
  await expect(page.getByText('Finished.')).toBeVisible();

  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Cards for today' })).toBeVisible();
  await page.goto('/');
  await page.getByRole('link', { name: 'Review (3)' }).click(); // the bar says how many are due
  await expect(page.getByText('3 to go. New card')).toBeVisible();
  await page.getByRole('button', { name: 'Show the answer' }).click();
  await shot(page, 'review');
  await page.keyboard.press('1'); // forgot: comes back at the end of this sitting
  await expect(page.getByText('3 to go. New card')).toBeVisible();
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Show the answer' }).click();
    await page.getByRole('button', { name: /^Good/ }).click();
  }
  await expect(page.getByText('You forgot this one earlier')).toBeVisible();
  await page.getByRole('button', { name: 'Show the answer' }).click();
  await page.getByRole('button', { name: /^Good/ }).click();
  await expect(page.getByRole('heading', { name: 'All 3 cards done' })).toBeVisible();
  await page.reload();
  await expect(page.getByText('None are due.')).toBeVisible();

  await page.goto('/');
  await page.getByRole('heading', { name: 'Python basics' }).getByRole('link').click();
  await page.getByRole('link', { name: 'What you know' }).click();
  await expect(page.getByRole('heading', { name: 'Worth another look' })).toBeVisible();
  await expect(page.getByRole('link', { name: /VARIABLES.*(getting there|known well)/ })).toBeVisible();
  await shot(page, 'knowledge');
  await page.getByRole('link', { name: 'Practise these' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Practise weak topics|Nothing to practise right now/);
});

test('another learner cannot open or practise a private course', async ({ page }) => {
  await signIn(page, 'Long lecture next');
  await importBasics(page);
  const href = await page.getByRole('heading', { name: 'Python basics' }).getByRole('link').getAttribute('href');
  await page.context().clearCookies();
  await signIn(page, 'Returning learner');
  expect((await page.goto(href!))!.status()).toBe(404);
  await page.goto(`/practice?course=${href!.split('/').at(-1)}`);
  await expect(page.getByText('Nothing to practise right now')).toBeVisible();
});
