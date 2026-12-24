import { test, expect } from '@playwright/test';

test('an unauthenticated session check redirects protected routes to login', async ({ page }) => {
  const sessionStatuses: number[] = [];
  const pageErrors: string[] = [];

  page.on('response', response => {
    if (response.url().endsWith('/api/v1/auth/me')) sessionStatuses.push(response.status());
  });
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/api/v1/auth/dev-session', route => route.fulfill({ status: 404 }));

  await page.goto('/government/dashboard');

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Sign in to your workspace' })).toBeVisible();
  await expect.poll(() => sessionStatuses).toContain(401);
  expect(pageErrors).toEqual([]);
});
