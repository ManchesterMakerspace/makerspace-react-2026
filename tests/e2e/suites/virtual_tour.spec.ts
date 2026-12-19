import { expect, Page, test } from '@playwright/test';
import { AuthPage } from '../pages/AuthPage';
import { AdminVolunteerPage } from '../pages/AdminVolunteerPage';
import { adminMember, basicMember } from '../fixtures/testData';

async function viewTool(page: Page) {
  await page.getByRole('button', { name: 'Woodshop', exact: true }).click();
  await page.getByRole('button', { name: /^Jointer/ }).click();
  const tool = page.getByRole('dialog', { name: 'Jointer' });
  await expect(tool).toBeVisible();
  return tool;
}

test('an affected tool advertises a bounty without requiring its checkout', async ({ page, browser, baseURL }) => {
  const title = `Inspect work area ${Date.now()}`;
  await new AuthPage(page).signIn(adminMember.email, adminMember.password);
  const admin = new AdminVolunteerPage(page);
  await admin.goto();
  await admin.goToTab('Bounty Tasks');
  await page.getByRole('button', { name: 'Create Task' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Title' }).fill(title);
  await dialog.getByRole('textbox', { name: 'Description' }).fill('Check the area around the tools.');
  await dialog.getByRole('combobox', { name: /Task Type/ }).click();
  await page.getByRole('option', { name: /Reusable/ }).click();
  await dialog.getByRole('combobox', { name: /Shop \(optional\)/ }).click();
  await page.getByRole('option', { name: 'Woodshop' }).click();
  await dialog.getByRole('combobox', { name: /Tool affected/ }).click();
  for (const name of ['Jointer', 'Drill Press']) await page.getByRole('option', { name }).click();
  await page.keyboard.press('Escape');
  const created = page.waitForResponse(r => r.url().endsWith('/api/admin/volunteer_tasks') && r.request().method() === 'POST');
  await dialog.getByRole('button', { name: 'Submit' }).click();
  const task = await (await created).json();
  expect(task.affectedToolNames.sort()).toEqual(['Drill Press', 'Jointer']);
  expect(task.prerequisiteToolIds).toEqual([]);
  await expect(dialog).toHaveCount(0);
  await page.getByRole('combobox', { name: /Filter by Status/ }).click();
  await page.getByRole('option', { name: 'Reusable' }).click();
  await admin.selectTaskByTitle(title);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog.getByRole('combobox', { name: /Tool affected/ }).click();
  await page.getByRole('option', { name: 'Drill Press' }).click();
  await page.keyboard.press('Escape');
  const edited = page.waitForResponse(r => r.url().endsWith(`/api/admin/volunteer_tasks/${task.id}`) &&
    ['PUT', 'PATCH'].includes(r.request().method()));
  await dialog.getByRole('button', { name: 'Submit' }).click();
  expect((await (await edited).json()).affectedToolNames).toEqual(['Jointer']);

  const visitor = await browser.newPage({ baseURL });
  try {
    await visitor.goto('/tour');
    const guest = await viewTool(visitor);
    await expect(guest.getByRole('link', { name: title })).toHaveAttribute('href', '/volunteer/bounties');
    await expect(guest.getByRole('link', { name: 'Request checkout' })).toHaveCount(0);
    await visitor.keyboard.press('Escape');
    await new AuthPage(visitor).signIn(basicMember.email, basicMember.password);
    await visitor.goto('/workshops');
    await visitor.getByRole('link', { name: 'Virtual makerspace tour' }).click();
    const member = await viewTool(visitor);
    await expect(member.getByRole('link', { name: 'Request checkout' })).toBeVisible();
    await member.getByRole('link', { name: title }).click();
    await expect(visitor).toHaveURL(new URL(`/volunteer/tasks/${task.id}`, baseURL).href);
    await expect(visitor.getByRole('button', { name: 'Claim bounty' })).toBeVisible();
    await expect(visitor.getByText(/ticket assignee/)).toHaveCount(0);
    const claimed = visitor.waitForResponse(r => r.url().endsWith(`/api/volunteer/tasks/${task.id}/claim`));
    await visitor.getByRole('button', { name: 'Claim bounty' }).click();
    const child = await (await claimed).json();
    expect(child.id).not.toBe(task.id);
    await expect(visitor).toHaveURL(new URL(`/volunteer/tasks/${child.id}`, baseURL).href);
    await expect(visitor.getByText('Affected tools: Jointer')).toBeVisible();
    await expect(visitor.getByRole('button', { name: 'Submit completion for verification' })).toBeVisible();
    await visitor.goto('/tour');
    const claimedTool = await viewTool(visitor);
    await expect(claimedTool.getByRole('link', { name: 'Request checkout' })).toBeVisible();
    await expect(claimedTool.getByText(title)).toHaveCount(0);
  } finally {
    await visitor.close();
  }
});
