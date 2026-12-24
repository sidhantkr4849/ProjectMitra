import { test, expect } from '@playwright/test';

test('development auto-login switches roles, persists refreshes, and keeps API permissions enforced', async ({ page }) => {
  test.skip(process.env.DEV_AUTO_LOGIN !== 'true', 'Run with DEV_AUTO_LOGIN=true to exercise the gated development session endpoint.');

  await page.goto('/');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Infrastructure oversight built for public trust.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sign in to your workspace' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByLabel('Development role')).toHaveValue('GOVERNMENT_ADMIN');

  const administrator = await page.evaluate(async () => {
    const profile = await fetch('/api/v1/auth/me').then(response => response.json());
    const dashboard = await fetch('/api/v1/government/dashboard');
    return { profile: profile.data, dashboardStatus: dashboard.status };
  });
  expect(administrator.profile).toMatchObject({ name: 'Demo Government Admin', email: 'admin@projectmitra.local', role: 'GOVERNMENT_ADMIN' });
  expect(administrator.dashboardStatus).toBe(200);

  await page.goto('/login');
  await page.getByLabel('Demo email').fill('anything-not-a-real-account');
  await page.getByLabel('Password').fill('any-non-empty-demo-password');
  await page.getByLabel('Demo role').selectOption('CONTRACTOR');
  await page.getByRole('button', { name: 'Enter demo workspace' }).click();
  await expect(page).toHaveURL(/contractor\/dashboard$/);
  const contractor = await page.evaluate(async () => (await fetch('/api/v1/auth/me').then(response => response.json())).data);
  expect(contractor).toMatchObject({ role: 'CONTRACTOR', email: 'contractor@projectmitra.local' });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByLabel('Development role').selectOption('GOVERNMENT_ADMIN');
  await expect(page).toHaveURL(/government\/dashboard$/);

  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByLabel('Development role').selectOption('GOVERNMENT_EMPLOYEE');
  await expect(page.getByText('Government employee preview · read-only portfolio access.')).toBeVisible();
  const employee = await page.evaluate(async () => {
    const profile = await fetch('/api/v1/auth/me').then(response => response.json());
    const dashboard = await fetch('/api/v1/government/dashboard');
    const write = await fetch('/api/v1/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    const directory = await fetch('/api/v1/users');
    return { profile: profile.data, dashboardStatus: dashboard.status, writeStatus: write.status, directoryStatus: directory.status };
  });
  expect(employee.profile).toMatchObject({ name: 'Demo Government Employee', email: 'employee@projectmitra.local', role: 'GOVERNMENT_EMPLOYEE' });
  expect(employee.dashboardStatus).toBe(200);
  expect(employee.writeStatus).toBe(403);
  expect(employee.directoryStatus).toBe(403);

  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByLabel('Development role').selectOption('CITIZEN');
  await expect(page).toHaveURL(/\/citizen$/);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByLabel('Development role')).toHaveValue('CITIZEN');
  await expect(page.getByRole('link', { name: /Public Projects/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /All Projects/ })).toHaveCount(0);
  await page.reload();
  await expect(page).toHaveURL(/\/citizen$/);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByLabel('Development role')).toHaveValue('CITIZEN');
  const citizen = await page.evaluate(async () => {
    const profile = await fetch('/api/v1/auth/me').then(response => response.json());
    const privateDashboard = await fetch('/api/v1/government/dashboard');
    const privateProjects = await fetch('/api/v1/projects');
    const privateProgress = await fetch('/api/v1/progress');
    const privateInspections = await fetch('/api/v1/inspections');
    const privateEvidence = await fetch('/api/v1/evidence');
    const publicProjects = await fetch('/api/v1/public/projects');
    const publicEvidenceResponse = await fetch('/api/v1/public/evidence');
    const publicEvidence = await publicEvidenceResponse.json();
    return { profile: profile.data, dashboardStatus: privateDashboard.status, projectStatus: privateProjects.status, progressStatus: privateProgress.status, inspectionsStatus: privateInspections.status, privateEvidenceStatus: privateEvidence.status, publicStatus: publicProjects.status, publicEvidenceStatus: publicEvidenceResponse.status, publicEvidenceItems: publicEvidence.data };
  });
  expect(citizen.profile).toMatchObject({ name: 'Demo Citizen', email: 'citizen@projectmitra.local', role: 'CITIZEN' });
  expect(citizen.dashboardStatus).toBe(403);
  expect(citizen.projectStatus).toBe(403);
  expect(citizen.progressStatus).toBe(403);
  expect(citizen.inspectionsStatus).toBe(403);
  expect(citizen.privateEvidenceStatus).toBe(403);
  expect(citizen.publicStatus).toBe(200);
  expect(citizen.publicEvidenceStatus).toBe(200);
  expect(citizen.publicEvidenceItems.every((item: { isPublicApproved: boolean; verificationStatus: string }) => item.isPublicApproved && item.verificationStatus === 'VERIFIED')).toBe(true);

  await page.getByLabel('Development role').selectOption('GOVERNMENT_ADMIN');
  await expect(page).toHaveURL(/government\/dashboard$/);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByLabel('Development role')).toHaveValue('GOVERNMENT_ADMIN');
});
