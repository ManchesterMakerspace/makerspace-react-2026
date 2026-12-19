import { test, expect } from '@playwright/test';

test('App loads and membership options are present after seed', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Our Membership Options' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'One Month' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Three Months' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'One Year' })).toBeVisible();
});

test('Home smoke renders the membership options table', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText(/membership options|one month/i).first()).toBeVisible();
  await expect(page.getByText(/something went wrong|cannot read propert/i)).not.toBeVisible();
  expect((await page.locator('body').innerText()).trim().length).toBeGreaterThan(10);
});

test('Landing page uses the signup-eligible invoice options endpoint', async ({ page }) => {
  const catalogRequest = page.waitForRequest(request =>
    new URL(request.url()).pathname === '/api/invoice_options/signup'
  );
  await page.goto('/');
  await catalogRequest;
  await expect(page.getByRole('cell', { name: 'One Month', exact: true })).toBeVisible();
});

test('Membership options table loads on home page before registration', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('cell', { name: 'One Month' })).toBeVisible();
});

test('Landing page follows System and remembers the selected appearance', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const config = await page.request.get('/api/config');
  expect(config.ok()).toBeTruthy();
  const { background_hue: hue } = await config.json();
  const meta = page.locator('meta[name="background-hue"]');
  if (hue === undefined) await expect(meta).toHaveCount(0);
  else await expect(meta).toHaveAttribute('content', String(hue));
  await expect(page.locator('html')).toHaveAttribute('data-appearance', 'light');
  const appearance = page.getByRole('button', { name: 'Appearance' });
  await appearance.click();
  await page.getByRole('menuitemradio', { name: 'Dark' }).click();
  await page.reload();
  await expect(appearance).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-appearance', 'dark');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content',
    hue === undefined ? '#121212' : `hsl(${hue}, 22%, 9%)`);
});
