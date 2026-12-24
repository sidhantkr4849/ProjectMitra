import { test, expect, type Page } from '@playwright/test';

async function openMenu(page: Page) {
  const trigger = page.getByRole('button', { name: 'Open navigation' });
  if (await trigger.getAttribute('aria-expanded') !== 'true') {
    await expect(page.locator('#projectmitra-feature-drawer')).toHaveCount(0);
    await trigger.click();
  }
  await expect(page.getByRole('dialog', { name: 'ProjectMitra feature navigation' })).toBeVisible();
}

async function chooseRole(page: Page, role: string) {
  await openMenu(page);
  await page.getByLabel('Development role').selectOption(role);
}

test('homepage drawer, search, categories, direct routes, history and mobile access work together', async ({ page }) => {
  test.skip(process.env.DEV_AUTO_LOGIN !== 'true', 'Run with DEV_AUTO_LOGIN=true to exercise the development role switcher.');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Infrastructure oversight built for public trust.' })).toBeVisible();
  const trigger = page.getByRole('button', { name: 'Open navigation' });
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');

  await openMenu(page);
  await expect(page.getByRole('dialog', { name: 'ProjectMitra feature navigation' }).getByText('INFRASTRUCTURE INTELLIGENCE')).toBeVisible();
  await expect(page.getByRole('button', { name: 'HOME' })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'PROJECT MANAGEMENT' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'CONSTRUCTION MONITORING' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'AI INTELLIGENCE' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'REPORTS & ANALYTICS' })).toBeVisible();

  const projectGroup = page.getByRole('button', { name: 'PROJECT MANAGEMENT' });
  await projectGroup.click();
  await expect(projectGroup).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('link', { name: /Create New Project/ })).toBeHidden();
  await projectGroup.click();
  await expect(page.getByRole('link', { name: /Create New Project/ })).toBeVisible();

  const search = page.getByRole('searchbox', { name: 'Search features' });
  await search.fill('camera');
  for (const label of ['Live Monitoring', 'Site Cameras', 'Camera Management', 'Camera Analysis']) {
    await expect(page.getByRole('option', { name: new RegExp(label) })).toBeVisible();
  }
  await search.press('ArrowDown');
  await search.press('Enter');
  await expect(page).toHaveURL(/government\/live-monitoring|government\/cameras|government\/camera-management|government\/camera-analysis/);
  await expect(page.locator('#projectmitra-feature-drawer')).toHaveCount(0);

  await page.goto('/government/overview');
  await expect(page.locator('.topbar-title')).toHaveText('Dashboard overview');
  await page.reload();
  await expect(page).toHaveURL(/government\/overview$/);
  await expect(page.getByRole('heading', { name: 'Dashboard overview' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/government\/(live-monitoring|cameras|camera-management|camera-analysis)$/);
  await page.goForward();
  await expect(page).toHaveURL(/government\/overview$/);

  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#projectmitra-feature-drawer')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('button', { name: 'Close navigation' }).last().click();
  await expect(page.locator('#projectmitra-feature-drawer')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.locator('.feature-drawer-backdrop').click({ position: { x: 450, y: 12 } });
  await expect(page.locator('#projectmitra-feature-drawer')).toHaveCount(0);

  await page.setViewportSize({ width: 320, height: 740 });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByRole('dialog', { name: 'ProjectMitra feature navigation' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Close navigation' }).last().click();
  await expect(page.locator('#projectmitra-feature-drawer')).toHaveCount(0);

  await chooseRole(page, 'GOVERNMENT_EMPLOYEE');
  await expect(page).toHaveURL(/government\/dashboard$/);
  await openMenu(page);
  await expect(page.getByRole('link', { name: /Assigned Projects/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Create New Project/ })).toHaveCount(0);
  const employeeSearch = page.getByRole('searchbox', { name: 'Search features' });
  await employeeSearch.fill('assistant');
  await expect(page.getByRole('option', { name: /AI Assistant/ })).toBeVisible();
  await employeeSearch.fill('photo capture');
  await expect(page.getByRole('option', { name: /Photo Capture/ })).toBeVisible();
  await page.getByRole('option', { name: /Photo Capture/ }).click();
  await expect(page).toHaveURL(/\/government\/photo-capture$/);
  await expect(page.getByRole('heading', { name: 'Photo capture' })).toBeVisible();
  await page.getByLabel('Project').selectOption({ index: 1 });
  await page.context().grantPermissions(['camera', 'geolocation']);
  await page.context().setGeolocation({ latitude: 28.6139, longitude: 77.2090, accuracy: 12 });
  await page.getByRole('button', { name: 'Open live camera' }).click();
  await expect(page.getByRole('button', { name: 'Capture frame + GPS' })).toBeEnabled();
  await page.getByRole('button', { name: 'Capture frame + GPS' }).click();
  await expect(page.getByText('REVIEW BEFORE UPLOAD')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm and upload' }).click();
  await expect(page.getByText(/Evidence [a-f0-9]{24} saved as unverified/)).toBeVisible({ timeout: 15000 });
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await openMenu(page);
  await employeeSearch.fill('evidence');
  await page.getByRole('option', { name: /Construction Evidence/ }).click();
  await expect(page).toHaveURL(/\/evidence$/);
  await expect(page.getByRole('heading', { name: 'Construction evidence' })).toBeVisible();

  await chooseRole(page, 'CITIZEN');
  await expect(page).toHaveURL(/\/citizen$/);
  await openMenu(page);
  await expect(page.getByRole('button', { name: 'PUBLIC TRANSPARENCY' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Public Projects/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Public Evidence Gallery/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /All Projects/ })).toHaveCount(0);
  await page.getByRole('link', { name: /Public Evidence Gallery/ }).click();
  await expect(page).toHaveURL(/\/citizen\/evidence$/);
  await expect(page.getByRole('heading', { name: 'Public evidence gallery' })).toBeVisible();
  await page.goto('/government/projects');
  await expect(page).toHaveURL(/\/citizen$/);
  await expect(page.getByRole('heading', { name: /Explore public infrastructure projects/ })).toBeVisible();
  await page.goto('/government/photo-capture');
  await expect(page).toHaveURL(/\/citizen$/);

  await chooseRole(page, 'GOVERNMENT_ADMIN');
  await page.goto('/route-that-does-not-exist');
  await expect(page.getByRole('heading', { name: 'This page is not in ProjectMitra.' })).toBeVisible();
});
