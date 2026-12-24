import { expect, type Page } from '@playwright/test';

export async function signIn(page: Page, name: string) {
  await page.goto('/sign-in');
  await page.getByRole('button', { name }).click();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
}

export const PLAYLIST = 'https://www.youtube.com/playlist?list=PLbasics0001';

/** Import the three-lecture test playlist and return to Home on that course. */
export async function importBasics(page: Page) {
  await page.goto(`/import?link=${encodeURIComponent(PLAYLIST)}`);
  await page.getByRole('button', { name: 'Start studying' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('How to measure EXECUTION TIME');
}

export const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/shots/${name}.png` });
