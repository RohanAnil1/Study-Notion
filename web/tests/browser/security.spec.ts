import { expect, test } from '@playwright/test';
import { importBasics, signIn } from './helpers';

test('pages run under a strict security policy without breaking', async ({ page }) => {
  const blocked: string[] = [];
  page.on('console', (m) => { if (/Content Security Policy|violates/.test(m.text())) blocked.push(m.text()); });
  const reply = await page.goto('/');
  const policy = reply!.headers()['content-security-policy']!;
  expect(policy).toMatch(/script-src 'self' 'nonce-[\w+/=]+' 'strict-dynamic'/);
  expect((await page.goto('/'))!.headers()['content-security-policy']).not.toBe(policy); // new code each time
  await page.getByRole('radio', { name: '30 min' }).check();
  await expect(page.getByText(/Lectures 32 to \d+ fit/)).toBeVisible();

  await signIn(page, 'New learner');
  await importBasics(page);
  await page.getByRole('link', { name: 'Play lecture 1' }).click();
  await expect(page.locator('iframe')).toHaveAttribute('src', /youtube-nocookie\.com\/embed/);
  await page.goto('/account');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(blocked).toEqual([]);
});

test('requests from other sites and signed-out visitors are refused', async ({ page, request, baseURL }) => {
  const paths = ['/api/tutor', '/api/practice', '/api/speech', '/api/spoken-answer', '/api/position'];
  for (const path of paths) {
    expect((await request.post(path, { data: {}, headers: { origin: 'https://evil.example' } })).status(), path).toBe(403);
    expect((await request.post(path, { data: {}, headers: { origin: baseURL! } })).status(), path).toBe(401);
  }
  expect((await request.get('/api/cron/transcripts')).status()).toBe(401);
  expect((await request.get('/api/transcript?lecture=1')).status()).toBe(401);
  await signIn(page, 'New learner');
  const others = await page.evaluate(async () => (await fetch('/api/position', { method: 'POST', body: JSON.stringify({ lectureId: 1, position: 5 }) })).status);
  expect(others).toBe(404); // lecture 1 belongs to a course this learner hasn't started
});
