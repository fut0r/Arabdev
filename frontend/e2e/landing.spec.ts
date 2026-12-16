import { expect, test } from '@playwright/test';

test('homepage uses public totals and keeps discovery on Explore', async ({ page, request }) => {
  const calls: URL[] = [];
  page.on('request', (req) => {
    const url = new URL(req.url());
    if (url.pathname.startsWith('/api/v1/')) calls.push(url);
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'ما هو ArabDev؟' })).toBeVisible();
  await expect(page.locator('.home-team li')).toHaveCount(3);
  await expect(page.locator('main [role="feed"], .topic-list, .google-ad')).toHaveCount(0);
  const paths = ['developers?limit=1', 'browse?limit=1', 'browse?kind=question&limit=1'];
  const totals = await Promise.all(
    paths.map(async (path) => {
      const response = await request.get('/api/v1/' + path);
      expect(response.ok()).toBeTruthy();
      return String((await response.json()).total);
    }),
  );
  await expect(page.locator('.community-stats dd')).toHaveText(totals);
  expect(calls.map((url) => url.pathname + url.search).sort()).toEqual(paths.map((path) => '/api/v1/' + path).sort());
  await expect(page.locator('.welcome-actions a').first()).toHaveAttribute('href', '/register');
  await expect(page.locator('.home-about img')).toHaveAttribute('src', '/illustrations/developer.svg');
  await expect(page.locator('.home-source img')).toHaveAttribute('src', '/illustrations/stakeholder.svg');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('.home-about img')).toHaveAttribute('src', '/illustrations/developer-still.svg');
  await expect(page.locator('.home-source img')).toHaveAttribute('src', '/illustrations/stakeholder-still.svg');
  await page.locator('.shell-footer').getByRole('link', { name: 'الوسوم', exact: true }).click();
  await expect(page).toHaveURL('/explore');
});

test('homepage omits unavailable counts and preserves zero', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('arabdev.lang', 'en'));
  await page.route('**/api/v1/developers?*', (route) => route.fulfill({ status: 503 }));
  await page.route('**/api/v1/browse?*', (route) =>
    route.fulfill({ json: { total: route.request().url().includes('question') ? 0 : null } }),
  );
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Meet the team' })).toBeVisible();
  await expect(page.locator('.community-stats dt')).toHaveText(['Questions']);
  await expect(page.locator('.community-stats dd')).toHaveText(['0']);
  await expect(page.locator('.home-team a[href^="mailto:"]')).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
