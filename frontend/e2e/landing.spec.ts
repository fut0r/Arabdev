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
  const footer = page.locator('.shell-footer');
  await expect(footer.locator('select')).toHaveCount(0);
  await footer.getByRole('link', { name: 'الوسوم', exact: true }).click();
  await expect(page).toHaveURL('/explore');
  await expect(footer.locator('select')).toHaveCount(2);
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
  await expect(page.locator('.shell-footer select')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('team profiles load on approach and each illustration starts in view', async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 540 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const profiles: string[] = [];
  await page.route('**/api/v1/users/*', (route) => {
    const username = new URL(route.request().url()).pathname.split('/').pop()!;
    profiles.push(username);
    return route.fulfill({ json: { username, avatar_url: '/icon-192.png?' + username } });
  });
  await page.goto('/');
  const developer = page.locator('.home-about img');
  const hands = page.locator('.home-source img');
  const members = page.locator('.home-team li');
  await expect(developer).toHaveAttribute('src', '/illustrations/developer-still.svg');
  await expect(hands).toHaveAttribute('src', '/illustrations/stakeholder-still.svg');
  expect(profiles).toEqual([]);
  await developer.scrollIntoViewIfNeeded();
  await expect(developer).toHaveAttribute('src', '/illustrations/developer.svg');
  await expect(hands).toHaveAttribute('src', '/illustrations/stakeholder-still.svg');

  await members.first().scrollIntoViewIfNeeded();
  for (const [index, username] of ['fut0r', 'malek', 'xpt_t'].entries()) {
    const member = members.nth(index);
    await expect(member.locator('.team-profile')).toHaveAttribute('href', '/u/' + username);
    await expect(member.locator('.ad-avatar img')).toHaveAttribute('src', '/icon-192.png?' + username);
  }
  await expect(members.first().locator('a[href="https://github.com/fut0r"]')).toHaveCount(1);
  await hands.scrollIntoViewIfNeeded();
  await expect(hands).toHaveAttribute('src', '/illustrations/stakeholder.svg');
  await expect(developer).toHaveAttribute('src', '/illustrations/developer-still.svg');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(hands).toHaveAttribute('src', '/illustrations/stakeholder-still.svg');
  await developer.scrollIntoViewIfNeeded();
  await expect(developer).toHaveAttribute('src', '/illustrations/developer-still.svg');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(developer).toHaveAttribute('src', '/illustrations/developer.svg');
  expect(profiles.sort()).toEqual(['fut0r', 'malek', 'xpt_t']);
});
