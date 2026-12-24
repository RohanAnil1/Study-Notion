import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { importBasics, signIn } from './helpers';

const SIZES = [{ name: 'desktop', width: 1440, height: 900 }, { name: 'phone', width: 390, height: 844 }];

/** Things that must hold on every page at every size, in both themes. */
async function check(page: Page, name: string) {
  const problems: string[] = [];
  for (const theme of ['light', 'dark'] as const) {
    for (const size of SIZES) {
      await page.setViewportSize(size);
      await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
      await page.mouse.move(1, 1); // so nothing is shown hovered
      await page.waitForTimeout(250);
      const where = `${name} ${size.name} ${theme}`;
      const file = `test-results/looks/${name}-${size.name}-${theme}`;
      if (size.name === 'phone' && theme === 'light') await page.screenshot({ path: `${file}-screen.png` });
      if (name === 'long-course') {
        await page.screenshot({ path: `${file}.png` });
      } else {
        // The bar fixed to the bottom would cover the middle of a full-page picture, so move it to the end
        const style = await page.addStyleTag({ content: '@media (max-width: 719px) { body { position: relative } nav[aria-label="Main"] { position: absolute !important } }' });
        await page.screenshot({ path: `${file}.png`, fullPage: true });
        await style.evaluate((s) => (s as HTMLStyleElement).remove());
      }
      const wide = await page.evaluate(() => {
        const limit = document.documentElement.clientWidth;
        if (document.documentElement.scrollWidth <= limit) return null;
        const worst = [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > limit + 1).at(-1);
        return `${document.documentElement.scrollWidth}px wide, because of <${worst?.tagName.toLowerCase()} class="${worst?.className}">`;
      });
      if (wide) problems.push(`${where}: ${wide}`);
      const { violations } = await new AxeBuilder({ page }).exclude('#video').exclude('nextjs-portal').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      for (const v of violations) problems.push(`${where}: ${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} (${n.any[0]?.message ?? n.failureSummary ?? ''})`).join(' | ')}`);
    }
  }
  expect.soft(problems, name).toEqual([]);
}

test.setTimeout(120_000);

test('public pages', async ({ page }) => {
  for (const [name, path] of [['public', '/'], ['sign-in', '/sign-in'], ['privacy', '/privacy'], ['missing', '/nothing-here']] as const) {
    await page.goto(path);
    await check(page, name);
  }
});

test('study pages', async ({ page }) => {
  await signIn(page, 'Returning learner');
  await check(page, 'home');
  for (const [name, path] of [['library', '/library'], ['import-empty', '/import'], ['import-list', '/import?link=PLbasics0001'], ['account', '/account'], ['review-empty', '/review'], ['practice-empty', '/practice']] as const) {
    await page.goto(path);
    await check(page, name);
  }
});

test('lecture, course and practice pages', async ({ page }) => {
  await signIn(page, 'New learner');
  await importBasics(page);
  await page.getByRole('link', { name: 'Play lecture 1' }).click();
  const tutor = page.getByRole('tabpanel', { name: 'Tutor' });
  await tutor.getByLabel('Your question').fill('What is a function?', { timeout: 15_000 });
  await page.keyboard.press('Enter');
  await expect(tutor.getByRole('button', { name: 'Read aloud' })).toBeVisible();
  await check(page, 'lecture');
  await page.getByRole('tab', { name: 'Practice' }).click();
  const practice = page.getByRole('tabpanel', { name: 'Practice' });
  const make = practice.getByRole('button', { name: 'Make the quiz and cards' });
  const begin = practice.getByRole('button', { name: /^Start the quiz/ });
  await expect(make.or(begin)).toBeVisible();
  if (await make.isVisible()) await make.click();
  await begin.click();
  await practice.getByRole('list').getByRole('button').first().click();
  await expect(practice.getByRole('button', { name: 'Next question' })).toBeVisible();
  await check(page, 'quiz');
  await page.getByRole('button', { name: 'Finish lecture 1' }).click();
  await expect(page.getByText('Finished.')).toBeVisible();
  await page.goto('/review');
  await page.getByRole('button', { name: 'Show the answer' }).click();
  await check(page, 'review');
  await page.goto('/');
  await page.getByRole('heading', { name: 'Python basics' }).getByRole('link').click();
  await expect(page.getByRole('link', { name: 'What you know' })).toBeVisible();
  await check(page, 'course');
  await page.getByRole('link', { name: 'What you know' }).click();
  await expect(page.getByRole('heading', { name: 'What you know' })).toBeVisible();
  await check(page, 'knowledge');
  await page.goto(`${new URL(page.url()).pathname}/settings`);
  await expect(page.getByRole('button', { name: 'Save course' })).toBeVisible();
  await check(page, 'settings');

  // Leave no cards due, because other tests use this learner too
  await page.goto('/library');
  await page.getByRole('link', { name: 'Python basics' }).first().click();
  await page.getByRole('link', { name: /^Lecture 1 / }).click();
  await page.getByRole('button', { name: 'Mark as not finished' }).click();
  await expect(page.getByRole('button', { name: 'Finish lecture 1' })).toBeVisible();
});

test('on a phone, what matters stays in view', async ({ page }) => {
  await page.setViewportSize(SIZES[1]!);
  await signIn(page, 'Long lecture next'); // 90 of 93 watched
  const next = page.getByRole('link', { name: /^Lecture 91 / });
  expect((await next.boundingBox())!.y).toBeLessThan(900);
  const past = page.getByRole('button', { name: 'Hours 1 to 13, 90 lectures watched' });
  await expect(page.getByRole('link', { name: /^Lecture 32 / })).toBeHidden();
  await past.click();
  await expect(page.getByRole('link', { name: /^Lecture 32 Functions in Python are easy/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/looks/home-past-open-phone-light.png' });

  await page.context().clearCookies();
  await signIn(page, 'New learner');
  await page.goto('/library');
  await page.getByRole('link', { name: 'Python basics' }).first().click();
  await page.getByRole('link', { name: 'Lecture 1 ' }).first().click();
  await page.getByRole('tab', { name: 'Practice' }).click();
  const practice = page.getByRole('tabpanel', { name: 'Practice' });
  await practice.getByRole('button', { name: /^Start the quiz/ }).click();
  await practice.getByRole('list').getByRole('button').first().click();
  const go = practice.getByRole('button', { name: 'Next question' });
  await expect(go).toBeInViewport({ ratio: 1 });
  const bar = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!;
  const button = (await go.boundingBox())!;
  expect(button.y + button.height).toBeLessThanOrEqual(bar.y);
  await page.screenshot({ path: 'test-results/looks/quiz-marked-phone-light.png' });
});

test('a 300-lecture course', async ({ page }) => {
  await signIn(page, 'New learner');
  await page.goto('/import?link=PLlongcourse1');
  await expect(page.getByText('300 of 300 videos')).toBeVisible();
  await page.getByRole('button', { name: 'Start studying' }).click();
  await expect(page.getByText('You have watched 0 of 300 lectures')).toBeVisible({ timeout: 15_000 });
  const began = Date.now();
  await page.reload();
  await expect(page.getByRole('link', { name: /^Lecture 300 / })).toBeAttached();
  console.log(`Home with 300 lectures: ${Date.now() - began} ms`);
  await check(page, 'long-course');
  await page.setViewportSize(SIZES[1]!);
  await page.getByRole('link', { name: /^Lecture 150 / }).scrollIntoViewIfNeeded();
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await page.screenshot({ path: 'test-results/looks/long-course-phone-light-middle.png' });
});

test('sign-in as a visitor sees it', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByRole('region', { name: 'Test accounts' }).evaluate((e) => e.remove()); // never there in production
  await check(page, 'sign-in-google');
  let asked = '';
  await page.route('https://accounts.google.com/**', (route) => { asked = route.request().url(); return route.fulfill({ body: 'Google' }); });
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect.poll(() => asked).toContain('redirect_uri=http%3A%2F%2Flocalhost%3A3100%2Fapi%2Fauth%2Fcallback%2Fgoogle');
});

test('empty, finished and failed states', async ({ page }) => {
  await signIn(page, 'Finished learner');
  await page.goto('/?course=2');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await check(page, 'home-finished');

  await page.context().clearCookies();
  await signIn(page, 'Long lecture next');
  await check(page, 'home-too-long');
  await page.goto('/import?link=PLgone000001');
  await expect(page.getByRole('main').getByRole('alert')).toBeVisible();
  await check(page, 'import-failed');

  await page.goto('/');
  await page.route('**/api/transcript?*', (route) => route.fulfill({ json: { status: 'waiting', study: 'none' } }));
  await page.getByRole('link', { name: /^Play lecture/ }).click();
  await expect(page.getByRole('heading', { name: 'The tutor isn’t ready for this lecture yet' })).toBeVisible();
  await check(page, 'lecture-waiting');
  await page.unroute('**/api/transcript?*');

  await importBasics(page);
  await page.getByRole('link', { name: 'Play lecture 1' }).click();
  const limit = 'You’ve used today’s 8 tutor questions. You get more tomorrow, or add your own free Groq key in Account to keep going now.';
  await page.route('**/api/tutor', (route) => route.fulfill({ status: 429, json: { message: limit } }));
  const tutor = page.getByRole('tabpanel', { name: 'Tutor' });
  await tutor.getByLabel('Your question').fill('What is a function?', { timeout: 15_000 });
  await page.keyboard.press('Enter');
  await expect(tutor.getByRole('alert')).toContainText('today’s 8 tutor questions');
  await check(page, 'lecture-limit');
});

test('home without courses', async ({ page }) => {
  await signIn(page, 'Finished learner');
  await page.goto('/library');
  const mine = page.getByRole('region', { name: 'Your courses' }).getByRole('heading', { level: 3 }).getByRole('link');
  const paths: string[] = [];
  while (await mine.count()) {
    paths.push((await mine.first().getAttribute('href'))!);
    await page.goto(paths.at(-1)!);
    await page.getByRole('button', { name: 'Take off my list' }).click();
    await expect(page).toHaveURL(/\/library$/);
    await page.reload();
  }
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Start with your playlist');
  await check(page, 'home-empty');
  for (const path of paths) { // put them back for the other tests
    await page.goto(path);
    await page.getByRole('button', { name: 'Start this course' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
});
