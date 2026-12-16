import { test, expect, type Page, type APIRequestContext } from '@playwright/test';

test('guest appearance persists, RTL fits mobile, and discovery is public', async ({ page }) => {
  await page.goto('/appearance');
  await expect(page.getByRole('heading', { name: 'خصّص تجربتك' })).toBeVisible();
  await page.getByRole('combobox', { name: 'الخلفية', exact: true }).click();
  await page.getByRole('option', { name: 'شبكة', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'الخلفية', exact: true })).toHaveText('شبكة');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await page.goto('/developers');
  await expect(page.getByRole('heading', { name: 'Developers', exact: true })).toBeVisible();
  await page.goto('/projects');
  await expect(page.getByRole('heading', { name: 'Project gallery', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'ArabDev', exact: true }).click();
  await expect(page).toHaveURL('/');
});

async function signIn(page: Page, request: APIRequestContext) {
  const username = `dev${Date.now().toString(36)}`;
  const result = await request.post('http://127.0.0.1:8014/api/v1/auth/register', {
    data: {
      username,
      email: `${username}@example.com`,
      password: 'Sunrise2026!',
      password_confirm: 'Sunrise2026!',
      language: 'en',
    },
    headers: { 'X-ArabDev-Client': 'tests' },
  });
  expect(result.ok()).toBeTruthy();
  const auth = (await result.json()).tokens;
  await request.patch('http://127.0.0.1:8014/api/v1/users/me/settings', {
    data: { language: 'en' },
    headers: { Authorization: `Bearer ${auth.access_token}` },
  });
  // Complete onboarding through the existing API before exercising the editor.
  await request.post('http://127.0.0.1:8014/api/v1/users/me/onboarding/complete', {
    headers: { Authorization: `Bearer ${auth.access_token}` },
  });
  await page.goto('/login');
  await page.evaluate(() => localStorage.setItem('arabdev.lang', 'en'));
  await page.reload();
  await page.getByLabel('Email', { exact: true }).fill(`${username}@example.com`);
  await page.getByLabel('Password', { exact: true }).fill('Sunrise2026!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/dashboard');
  const skip = page.getByRole('button', { name: /skip/i });
  if (await skip.count()) await skip.first().click();
  return auth;
}

test('draft autosave survives reload and publishes a question with private notes', async ({ page, request }) => {
  await signIn(page, request);
  await page.goto('/create');
  await page.getByRole('combobox', { name: 'All types', exact: true }).click();
  await page.getByRole('option', { name: 'Question', exact: true }).click();
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('How can I preserve a draft?');
  await page.locator('[contenteditable="true"]').fill('A useful question with recoverable writing.');
  await expect(page.getByRole('status').filter({ hasText: 'Draft saved' })).toBeVisible({ timeout: 15000 });
  await page.reload();
  await page.getByRole('button', { name: 'Restore writing', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('How can I preserve a draft?');
  await expect(page.getByRole('status').filter({ hasText: 'Draft saved' })).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await page.waitForURL(/\/posts\/\d+$/);
  await expect(page.getByRole('heading', { name: 'How can I preserve a draft?' })).toBeVisible();
  await page.getByRole('button', { name: 'Organize bookmark', exact: true }).click();
  await page.getByLabel('Private note').fill('Only I should see this.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('rich editor and preview keep table markup and Arabic tags', async ({ page, request }) => {
  await signIn(page, request);
  await page.goto('/create');
  const editor = page.locator('[contenteditable="true"]');
  await editor.fill('API documentation');
  await editor.press('End');
  await editor.press('Enter');
  await page.getByRole('button', { name: 'Table', exact: true }).click();
  await page.getByRole('button', { name: 'Insert table', exact: true }).click();
  await expect(editor.locator('table')).toBeVisible();
  await expect(editor.locator('th').first()).toBeVisible();
  const tags = page.getByRole('combobox', { name: 'Tags', exact: true });
  await tags.fill('واجهات');
  await tags.press('Enter');
  await tags.press('Escape');
  await expect(page.getByRole('button', { name: 'Remove واجهات' })).toBeVisible();
  const previewTab = page.getByRole('tab', { name: 'Preview', exact: true });
  if (await previewTab.isVisible()) await previewTab.click();
  const preview = page.getByRole('article', { name: 'Preview' });
  await expect(preview.locator('table')).toBeVisible();
  await expect(preview).toContainText('واجهات');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('public pages survive slow startup, failed refresh allows retry, expired cookies require sign-in', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('arabdev.lang', 'en');
    localStorage.setItem('arabdev.session', '1');
  });
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let expired = false;
  await page.route('**/api/v1/auth/refresh', async (route) => {
    await pending;
    await route.fulfill({ status: expired ? 401 : 503, json: { code: expired ? 'token_invalid' : 'unavailable' } });
  });
  await page.goto('/');
  await expect(page.locator('.welcome-intro')).toBeVisible();
  await expect(page.locator('.platform-screen')).toBeVisible();
  release();
  await page.goto('/dashboard');
  await expect(page.locator('.session-notice')).toContainText('restore your session');
  expect(await page.evaluate(() => localStorage.getItem('arabdev.session'))).toBe('1');
  expired = true;
  await page.locator('.session-notice button').click();
  await expect(page).toHaveURL('/login');
  expect(await page.evaluate(() => localStorage.getItem('arabdev.session'))).toBeNull();
});

test('profile counts and links survive hidden advertising classes and failed follows', async ({ page, request }) => {
  await signIn(page, request);
  const username = 'writer' + Date.now().toString(36);
  const created = await request.post('http://127.0.0.1:8014/api/v1/auth/register', {
    headers: { 'X-ArabDev-Client': 'tests' },
    data: {
      username,
      email: username + '@example.com',
      password: 'Sunrise2026!',
      password_confirm: 'Sunrise2026!',
      language: 'en',
    },
  });
  expect(created.ok()).toBeTruthy();
  await page.goto('/u/' + username);
  await page.addStyleTag({ content: '.ad-link{display:none!important}' });
  const counter = page.locator('main a[href="/u/' + username + '/followers"]');
  await expect(counter).toContainText('0');
  const follow = page.locator('main').getByRole('button', { name: 'Follow @' + username, exact: true });
  await page.route('**/api/v1/users/*/follow', (route) => route.fulfill({ status: 503, json: { code: 'generic' } }), {
    times: 1,
  });
  await follow.click();
  await expect(follow).toBeEnabled();
  await expect(counter).toContainText('0');
  await follow.click();
  await expect(counter).toContainText('1');
  await counter.click();
  await expect(page).toHaveURL('/u/' + username + '/followers');
  await expect(page.locator('main a[href^="/u/dev"]').first()).toBeVisible();
  await page.goto('/u/' + username);
  await page
    .locator('main')
    .getByRole('button', { name: 'Unfollow @' + username, exact: true })
    .click();
  await expect(counter).toContainText('0');
});

test('article headings and author remain visible with a content filter, and summary stays local', async ({
  page,
  request,
}) => {
  const auth = await signIn(page, request);
  const result = await request.post('http://127.0.0.1:8014/api/v1/posts', {
    headers: { Authorization: 'Bearer ' + auth.access_token, 'X-ArabDev-Client': 'tests' },
    data: {
      title: 'كيف يعمل التخزين المؤقت؟',
      kind: 'article',
      tags: [],
      link_url: null,
      image_media_id: null,
      content_html:
        '<h2>التخزين المؤقت</h2><p>تحتفظ ذاكرة التخزين المؤقت بنسخة من البيانات.</p><h3>Cache keys</h3><p>Each cache key identifies one value. A stale cache can contain outdated data.</p><pre><code>const x = 1;</code></pre>',
    },
  });
  expect(result.ok()).toBeTruthy();
  const post = await result.json();
  await page.goto('/posts/' + post.id);
  await page.addStyleTag({ content: '.ad-link{display:none!important}' });
  const toc = page.locator('main .article-index a');
  await expect(toc).toHaveText(['التخزين المؤقت', 'Cache keys']);
  await toc.nth(1).click();
  await expect(page).toHaveURL(/#article-section-2$/);
  const outbound: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') outbound.push(request.url());
  });
  await page.locator('.article-summary button').click();
  const excerpt = page.locator('.article-summary p[dir=auto]').first();
  await expect(excerpt).toBeVisible();
  await expect(page.locator('main .ad-prose')).toContainText(await excerpt.innerText());
  expect(outbound).toEqual([]);
  const author = page
    .locator('main a[href="/u/' + auth.user.username + '"]')
    .filter({ hasText: auth.user.username })
    .first();
  await author.click();
  await expect(page).toHaveURL('/u/' + auth.user.username);
});
