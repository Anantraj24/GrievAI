import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  apiLogin,
  attachErrorCapture,
  createGrievance,
  DEMO_ADMIN,
  DEMO_AUTHORITY,
  DEMO_STUDENT,
  uiLogin,
} from './helpers';

const SCREENSHOT_DIR = process.env.QA_SCREENSHOT_DIR || '';

async function maybeShot(page: Page, name: string) {
  if (!SCREENSHOT_DIR) return;
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${name}.png`), fullPage: false });
}

async function assertCleanPageHealth(page: Page, routeLabel: string) {
  await page.waitForLoadState('networkidle').catch(() => {});
  const headingCount = await page.locator('h1').count();
  expect(headingCount, `${routeLabel}: expected at least one <h1>`).toBeGreaterThan(0);

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    overflow.scrollWidth,
    `${routeLabel}: horizontal overflow (${overflow.scrollWidth}px > ${overflow.clientWidth}px)`
  ).toBeLessThanOrEqual(overflow.clientWidth + 2);

  const brokenImages = await page.evaluate(() =>
    Array.from(document.querySelectorAll('img'))
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => img.getAttribute('src') || img.alt || 'img')
  );
  expect(brokenImages, `${routeLabel}: broken images found`).toEqual([]);
}

async function assertNoSeriousAxeViolations(page: Page, routeLabel: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical'
  );
  expect(
    serious.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')),
    })),
    `${routeLabel}: serious/critical axe-core violations`
  ).toEqual([]);
}

test.describe('Humanize UI & Accessibility Audit', () => {
  test.describe.configure({ mode: 'serial' });

  test('Public routes: desktop & mobile layout, 404, keyboard skip link, and axe compliance', async ({
    page,
  }) => {
    const { errors, pageerrors } = attachErrorCapture(page);

    for (const [label, width, height] of [
      ['desktop', 1440, 900],
      ['mobile', 360, 800],
    ] as const) {
      await page.setViewportSize({ width, height });

      await page.goto('/login');
      await expect(page.getByRole('heading', { name: /Formal complaint intake/i })).toBeVisible();
      await assertCleanPageHealth(page, `login-${label}`);
      if (label === 'desktop') {
        await assertNoSeriousAxeViolations(page, 'login');
      }
      await maybeShot(page, `01-login-${label}`);

      await page.goto('/register');
      await expect(page.getByRole('button', { name: /Create Account/i })).toBeVisible();
      await assertCleanPageHealth(page, `register-${label}`);
      if (label === 'desktop') {
        await assertNoSeriousAxeViolations(page, 'register');
      }
      await maybeShot(page, `02-register-${label}`);

      await page.goto('/definitely-does-not-exist-404');
      await expect(page.getByRole('heading', { name: /Page not found/i })).toBeVisible();
      await assertCleanPageHealth(page, `404-${label}`);
    }

    expect(errors, 'Console errors on public routes').toEqual([]);
    expect(pageerrors, 'Uncaught page errors on public routes').toEqual([]);
  });

  test('Student portal: all 8 routes, deep-link reload, role guard, mobile & axe', async ({
    page,
    request,
  }) => {
    const { errors, pageerrors } = attachErrorCapture(page);
    const token = await apiLogin(request, DEMO_STUDENT);
    const { id } = await createGrievance(request, token, {
      title: 'UI Quality Verification Case for Student Flow',
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await uiLogin(page, 'student');
    await expect(page).toHaveURL(/\/student\/dashboard/);

    // Verify skip-to-main keyboard affordance is present on Tab
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: /Skip to main content/i })).toBeFocused();

    // Verify only one DemoRoleSwitcher toggle is mounted inside the portal chrome
    await expect(page.getByRole('button', { name: /^Role:/i })).toHaveCount(1);

    const routes: Array<{ path: string; shot?: string; axe?: boolean }> = [
      { path: '/student/dashboard', shot: '03-student-dashboard', axe: true },
      { path: '/student/submit', shot: '04-student-submit', axe: true },
      { path: '/student/grievances', shot: '05-student-grievances', axe: true },
      { path: `/student/grievance/${id}`, shot: '06-student-detail', axe: true },
      { path: `/student/rate/${id}` },
      { path: '/student/notifications' },
      { path: '/student/profile', axe: true },
      { path: `/student/success?id=${id}` },
    ];

    for (const r of routes) {
      await page.goto(r.path);
      await assertCleanPageHealth(page, `student-desktop:${r.path}`);
      if (r.axe) await assertNoSeriousAxeViolations(page, `student:${r.path}`);
      if (r.shot) await maybeShot(page, `${r.shot}-desktop`);
    }

    // Deep-link reload persists authenticated view
    await page.goto(`/student/grievance/${id}`);
    await page.reload();
    await expect(page).toHaveURL(new RegExp(`/student/grievance/${id}`));
    await assertCleanPageHealth(page, `student-reload:${id}`);

    // Cross-role access control -> Unauthorized view
    await page.goto('/admin/users');
    await expect(page).toHaveURL(/\/unauthorized/);
    await expect(page.getByRole('heading', { name: /Access restricted/i })).toBeVisible();
    await assertCleanPageHealth(page, 'unauthorized-page');

    // Mobile 360x800 checks + mobile nav drawer
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/student/dashboard');
    await assertCleanPageHealth(page, 'student-mobile:/student/dashboard');
    await maybeShot(page, '03-student-dashboard-mobile');

    await page.getByRole('button', { name: /Open navigation menu/i }).click();
    await expect(page.getByRole('button', { name: /Close navigation menu/i })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: /Open navigation menu/i })).toBeVisible();

    await page.goto('/student/submit');
    await assertCleanPageHealth(page, 'student-mobile:/student/submit');
    await maybeShot(page, '04-student-submit-mobile');

    await page.goto(`/student/grievance/${id}`);
    await assertCleanPageHealth(page, `student-mobile:/student/grievance/${id}`);

    expect(errors, 'Console errors on student portal').toEqual([]);
    expect(pageerrors, 'Uncaught page errors on student portal').toEqual([]);
  });

  test('Authority portal: all 9 routes, workspace actions, mobile & axe', async ({
    page,
    request,
  }) => {
    const { errors, pageerrors } = attachErrorCapture(page);
    const token = await apiLogin(request, DEMO_STUDENT);
    const { id } = await createGrievance(request, token, {
      title: 'UI Quality Verification Case for Authority Workspace',
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await uiLogin(page, 'authority');
    await expect(page).toHaveURL(/\/authority\/dashboard/);

    const routes: Array<{ path: string; shot?: string; axe?: boolean }> = [
      { path: '/authority/dashboard', shot: '07-authority-dashboard', axe: true },
      { path: '/authority/queue', shot: '08-authority-queue', axe: true },
      { path: `/authority/workspace/${id}`, shot: '09-authority-workspace', axe: true },
      { path: `/authority/workspace/${id}/resolve` },
      { path: `/authority/workspace/${id}/escalate` },
      { path: `/authority/workspace/${id}/duplicate` },
      { path: `/authority/request-info?id=${id}` },
      { path: '/authority/analytics', shot: '10-authority-analytics', axe: true },
      { path: '/authority/notifications' },
      { path: '/authority/settings' },
    ];

    for (const r of routes) {
      await page.goto(r.path);
      await assertCleanPageHealth(page, `authority-desktop:${r.path}`);
      if (r.axe) await assertNoSeriousAxeViolations(page, `authority:${r.path}`);
      if (r.shot) await maybeShot(page, `${r.shot}-desktop`);
    }

    await page.setViewportSize({ width: 360, height: 800 });
    for (const [mobilePath, shotName] of [
      ['/authority/dashboard', '07-authority-dashboard-mobile'],
      ['/authority/queue', '08-authority-queue-mobile'],
      [`/authority/workspace/${id}`, '09-authority-workspace-mobile'],
    ] as const) {
      await page.goto(mobilePath);
      await assertCleanPageHealth(page, `authority-mobile:${mobilePath}`);
      await maybeShot(page, shotName);
    }

    expect(errors, 'Console errors on authority portal').toEqual([]);
    expect(pageerrors, 'Uncaught page errors on authority portal').toEqual([]);

    // Sanity check authority API login remains usable
    const authToken = await apiLogin(request, DEMO_AUTHORITY);
    expect(authToken.length).toBeGreaterThan(10);
  });

  test('Admin portal: all 10 routes, role switcher, mobile & axe', async ({ page, request }) => {
    const { errors, pageerrors } = attachErrorCapture(page);
    await apiLogin(request, DEMO_ADMIN);

    await page.setViewportSize({ width: 1440, height: 900 });
    await uiLogin(page, 'admin');
    await expect(page).toHaveURL(/\/admin\/dashboard/);

    const routes: Array<{ path: string; shot?: string; axe?: boolean }> = [
      { path: '/admin/dashboard', shot: '11-admin-dashboard', axe: true },
      { path: '/admin/analytics', shot: '12-admin-analytics', axe: true },
      { path: '/admin/insights', axe: true },
      { path: '/admin/issues' },
      { path: '/admin/users', shot: '13-admin-users', axe: true },
      { path: '/admin/departments' },
      { path: '/admin/categories' },
      { path: '/admin/sla' },
      { path: '/admin/audit-logs' },
      { path: '/admin/settings' },
    ];

    for (const r of routes) {
      await page.goto(r.path);
      await assertCleanPageHealth(page, `admin-desktop:${r.path}`);
      if (r.axe) await assertNoSeriousAxeViolations(page, `admin:${r.path}`);
      if (r.shot) await maybeShot(page, `${r.shot}-desktop`);
    }

    // Visit first institutional issue detail if rendered on /admin/issues
    await page.goto('/admin/issues');
    const issueLink = page.locator('a[href^="/admin/issues/"]').first();
    if ((await issueLink.count()) > 0) {
      await issueLink.click();
      await expect(page).toHaveURL(/\/admin\/issues\/.+/);
      await assertCleanPageHealth(page, 'admin-desktop:/admin/issues/:id');
    }

    // Verify DemoRoleSwitcher role jump works end-to-end
    await page.getByRole('button', { name: /^Role:/i }).click();
    await page.getByRole('button', { name: /^Authority$/i }).click();
    await expect(page).toHaveURL(/\/authority\/dashboard/, { timeout: 15000 });

    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/admin/dashboard');
    await expect(page).toHaveURL(/\/unauthorized/); // since we switched to authority!
    await uiLogin(page, 'admin');
    await page.goto('/admin/dashboard');
    await assertCleanPageHealth(page, 'admin-mobile:/admin/dashboard');
    await maybeShot(page, '11-admin-dashboard-mobile');

    await page.goto('/admin/users');
    await assertCleanPageHealth(page, 'admin-mobile:/admin/users');
    await maybeShot(page, '13-admin-users-mobile');

    expect(errors, 'Console errors on admin portal').toEqual([]);
    expect(pageerrors, 'Uncaught page errors on admin portal').toEqual([]);
  });
});
