import { expect, test, type Page } from '@playwright/test';
import { importBasics, signIn } from './helpers';

const focused = (page: Page) => page.evaluate(() => {
  const e = document.activeElement as HTMLElement;
  const ring = getComputedStyle(e);
  return { text: (e.getAttribute('aria-label') || e.innerText || (e as HTMLInputElement).value || e.tagName).trim().slice(0, 60), ring: ring.outlineStyle !== 'none' && parseFloat(ring.outlineWidth) >= 2 };
});
/** Press Tab until something with this text has focus. Fails if it can't be reached. */
async function tabTo(page: Page, text: RegExp, most = 40) {
  for (let i = 0; i < most; i++) {
    await page.keyboard.press('Tab');
    if (text.test((await focused(page)).text)) return;
  }
  throw new Error(`Tab never reached ${text}`);
}

test('study without a mouse', async ({ page }) => {
  await signIn(page, 'New learner');
  await importBasics(page);
  await page.reload();
  await page.keyboard.press('Tab');
  expect((await focused(page)).text).toMatch(/Skip/);
  await page.keyboard.press('Enter');
  await tabTo(page, /^Play lecture 1/, 3); // the next lecture is the first thing in the page
  expect((await focused(page)).ring).toBe(true);

  await tabTo(page, /^45$/);
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('radio', { name: '30 min' })).toBeChecked();
  await tabTo(page, /Lecture\s+1/);

  await page.reload();
  await tabTo(page, /New learner/);
  await page.keyboard.press('Enter');
  await tabTo(page, /Account and AI keys/, 3);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('link', { name: 'Account and AI keys' })).toBeHidden();
  expect((await focused(page)).text).toMatch(/New learner/); // focus returns to the menu's button

  await tabTo(page, /^Play lecture 1/);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('tab', { name: 'Tutor' })).toBeVisible();
  await expect(page.getByLabel('Your question')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('tab', { name: 'Tutor' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Practice' })).toBeFocused();
  await expect(page.getByRole('tabpanel', { name: 'Practice' })).toBeVisible();
});

test('motion is dropped for people who ask for less', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('radio', { name: '1 hour' }).check();
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && Number(a.effect?.getComputedTiming().duration) > 50).length);
  expect(running).toBe(0);
});

test('the focus outline stands out on every colour it sits on', async ({ page }) => {
  // How strongly the outline of what has focus differs from the fill it is drawn on
  const contrast = () => page.evaluate(() => {
    const style = getComputedStyle(document.activeElement!);
    const light = (colour: string) => {
      const [r, g, b] = colour.match(/[\d.]+/g)!.slice(0, 3).map(Number).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const [a, b] = [light(style.outlineColor), light(style.backgroundColor)];
    return style.outlineStyle === 'none' ? 0 : (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
  await signIn(page, 'Returning learner');
  for (const theme of ['light', 'dark']) {
    await page.context().addCookies([{ name: 'theme', value: theme, domain: 'localhost', path: '/' }]);
    await page.goto('/?course=1'); // the 93-lecture course, whatever other tests have imported since
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    for (const lecture of [30, 32, 33, 60]) { // watched, next, fits, to go
      await page.keyboard.press('Shift'); // so the browser treats what follows as keyboard use
      await page.getByRole('link', { name: new RegExp(`^Lecture ${lecture} `) }).focus();
      expect(await contrast(), `lecture ${lecture}, ${theme}`).toBeGreaterThan(3);
    }
    await page.getByRole('link', { name: /^Lecture 32 / }).focus();
    await page.screenshot({ path: `test-results/shots/focus-next-${theme}.png` });
    await page.goto('/lecture/32');
    await page.keyboard.press('Shift');
    await page.getByRole('tab', { selected: true }).focus();
    expect(await contrast(), `selected tab, ${theme}`).toBeGreaterThan(3);
  }
});
