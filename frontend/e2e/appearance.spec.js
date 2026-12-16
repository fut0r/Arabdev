import { test, expect } from '@playwright/test';

test('reader choices apply to the document and survive a new page load', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('arabdev.lang', 'en'));
  await page.goto('/appearance');
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  const siteWidth = page.getByRole('combobox', { name: 'Site width', exact: true });
  for (const [label, size] of [
    ['Standard', '1128px'],
    ['Wide', '1320px'],
    ['Full width', '100%'],
  ]) {
    await siteWidth.click();
    await page.getByRole('option', { name: label, exact: true }).click();
    await expect(root).toHaveCSS('--ad-site-width', size);
  }
  await page.reload();
  await expect(siteWidth).toHaveText('Full width');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(root).toHaveAttribute('dir', 'ltr');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
