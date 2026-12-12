import { test, expect } from '@playwright/test';

test('Public landing page loads the seeded signup catalog', { tag: '@backup-signup-catalog' }, async ({ page }) => {
  await test.step('Fetch the signup catalog', async () => {
    const [catalog] = await Promise.all([
      page.waitForResponse(response =>
        response.request().method() === 'GET' && new URL(response.url()).pathname === '/api/invoice_options/signup'
      ),
      page.goto('/'),
    ]);
    expect(catalog.ok()).toBe(true);
  });

  await test.step('Render the seeded membership options', async () => {
    await expect(page.getByRole('heading', { name: 'Our Membership Options' })).toBeVisible();
    for (const plan of ['One Month', 'Three Months', 'One Year']) {
      await expect(page.getByRole('cell', { name: plan, exact: true })).toBeVisible();
    }
    await expect(page.getByText(/something went wrong|cannot read propert/i)).not.toBeVisible();
  });

  await test.step('Match the server hue and persist the appearance override', async () => {
    const config = await page.request.get('/api/config');
    expect(config.ok()).toBeTruthy();
    const { background_hue: hue } = await config.json();
    const meta = page.locator('meta[name="background-hue"]');
    if (hue === undefined) await expect(meta).toHaveCount(0);
    else {
      expect(Number.isInteger(hue) && hue >= 0 && hue < 360).toBe(true);
      await expect(meta).toHaveAttribute('content', String(hue));
    }
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-appearance', 'dark');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content',
      hue === undefined ? '#121212' : `hsl(${hue}, 22%, 9%)`);
    const appearance = page.getByRole('button', { name: 'Appearance' });
    await appearance.press('Enter');
    await expect(page.getByRole('menuitemradio', { name: 'System' })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('menuitemradio', { name: 'Light' }).press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-appearance', 'light');
    await page.reload();
    await expect(appearance).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-appearance', 'light');
  });
});
