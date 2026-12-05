import { expect, test, type Locator, type Page } from '@playwright/test';

/*
 * Employee grid e2e. Runs against the dev build, where the DEV ONLY role switcher replaces SSO
 * (SSO arrives in Phase 5). Data is the 20-row synthetic set in synthetic-employees.ts.
 *
 * AG Grid renders each row in the pinned-left and the centre container, both with the same `row-id`,
 * so cells are addressed by row-id + col-id, which is unique per cell.
 */

type Role = 'viewer' | 'editor' | 'hr_admin' | 'system_admin';

const grid = (page: Page): Locator => page.getByTestId('employee-grid');
const cell = (page: Page, rowId: string, colId: string): Locator =>
  grid(page).locator(`.ag-row[row-id="${rowId}"] .ag-cell[col-id="${colId}"]`);
const header = (page: Page, colId: string): Locator => grid(page).locator(`.ag-header-cell[col-id="${colId}"]`);
const inlineEditor = (page: Page): Locator => grid(page).locator('.ag-cell-inline-editing');

async function openAs(page: Page, role: Role): Promise<void> {
  await page.goto('/employees');
  await page.getByTestId('dev-role-switcher').selectOption(role);
  await expect(page.getByTestId('dev-role-switcher')).toHaveValue(role);
  await expect(cell(page, 'SYN-0001', 'employeeId')).toHaveText('SYN-0001');
}

/** Double-clicks a cell and reports whether an inline editor opened. */
async function tryEdit(page: Page, rowId: string, colId: string): Promise<boolean> {
  await cell(page, rowId, colId).dblclick();
  // Give the grid a moment to open an editor if it is going to.
  try {
    await inlineEditor(page).waitFor({ state: 'visible', timeout: 750 });
    return true;
  } catch {
    return false;
  }
}

test.describe('employee grid', () => {
  test('smoke: the grid loads all 20 synthetic employees', async ({ page }) => {
    await openAs(page, 'hr_admin');
    await expect(page.getByRole('heading', { name: 'Employees' })).toBeVisible();
    // aria-rowcount = data rows + 1 header row (independent of row virtualisation).
    await expect(grid(page).locator('[aria-rowcount]').first()).toHaveAttribute('aria-rowcount', '21');
    // employeeId is rendered once per row (pinned left), so this counts rendered data rows.
    await expect(grid(page).locator('.ag-row .ag-cell[col-id="employeeId"]')).toHaveCount(20);
    await expect(cell(page, 'SYN-0020', 'lastName')).toHaveText('Demo-Record');
  });

  test('Editor edits preferredName: dirty highlight, Save, value persists', async ({ page }) => {
    await openAs(page, 'editor');
    const target = cell(page, 'SYN-0001', 'preferredName');
    await expect(target).toHaveText('Al');
    await expect(page.getByTestId('save-button')).toBeDisabled();

    await target.dblclick();
    const input = inlineEditor(page).locator('input');
    await input.fill('Alfie');
    await input.press('Enter');

    await expect(inlineEditor(page)).toHaveCount(0);
    await expect(target).toHaveText('Alfie');
    await expect(target).toHaveClass(/cell-dirty/);
    await expect(page.getByTestId('dirty-count')).toHaveText('1 unsaved change(s)');

    await page.getByTestId('save-button').click();

    await expect(page.getByTestId('notice')).toContainText('Saved 1 change(s)');
    await expect(target).toHaveText('Alfie');
    await expect(target).not.toHaveClass(/cell-dirty/);
    await expect(page.getByTestId('dirty-count')).toHaveText('0 unsaved change(s)');
    await expect(page.getByTestId('save-button')).toBeDisabled();

    // Unsaved drafts are dropped on a role change, so the value surviving one proves it was saved.
    await page.getByTestId('dev-role-switcher').selectOption('system_admin');
    await expect(cell(page, 'SYN-0001', 'salary')).toBeVisible();
    await expect(cell(page, 'SYN-0001', 'preferredName')).toHaveText('Alfie');
  });

  test('Discard reverts an unsaved edit', async ({ page }) => {
    await openAs(page, 'editor');
    const target = cell(page, 'SYN-0003', 'preferredName');
    await target.dblclick();
    await inlineEditor(page).locator('input').fill('Charles');
    await inlineEditor(page).locator('input').press('Enter');
    await expect(target).toHaveText('Charles');

    await page.getByTestId('discard-button').click();
    await expect(target).toHaveText('Chaz');
    await expect(target).not.toHaveClass(/cell-dirty/);
  });

  test('an invalid edit is rejected with a message and nothing is staged', async ({ page }) => {
    await openAs(page, 'editor');
    const target = cell(page, 'SYN-0001', 'preferredName');
    await target.dblclick();
    const input = inlineEditor(page).locator('input');
    await input.fill('=HYPERLINK("http://evil")');
    await input.press('Enter');

    // invalidEditValueMode 'block': the editor stays open and the reason is shown.
    await expect(page.getByTestId('edit-error')).toContainText('formula characters');
    await expect(inlineEditor(page)).toHaveCount(1);

    await input.press('Escape');
    await expect(inlineEditor(page)).toHaveCount(0);
    await expect(page.getByTestId('edit-error')).toHaveCount(0);
    await expect(target).toHaveText('Al');
    await expect(target).not.toHaveClass(/cell-dirty/);
    await expect(page.getByTestId('dirty-count')).toHaveText('0 unsaved change(s)');
  });
});

test.describe('role differences', () => {
  test('Viewer: no salary column, nothing editable, no Save/Discard', async ({ page }) => {
    await openAs(page, 'viewer');
    await expect(header(page, 'lastName')).toBeVisible();
    await expect(header(page, 'salary')).toHaveCount(0);
    await expect(grid(page).locator('.ag-cell[col-id="salary"]')).toHaveCount(0);
    await expect(page.getByTestId('save-button')).toHaveCount(0);
    await expect(page.getByTestId('discard-button')).toHaveCount(0);
    await expect(page.getByText('Your role has read-only access.')).toBeVisible();

    expect(await tryEdit(page, 'SYN-0001', 'preferredName')).toBe(false);
    expect(await tryEdit(page, 'SYN-0001', 'nextReviewDate')).toBe(false);
    expect(await tryEdit(page, 'SYN-0001', 'lastName')).toBe(false);

    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText(['Employees', 'Reports']);
  });

  test('HR Admin: sees salary but cannot edit it (upload column)', async ({ page }) => {
    await openAs(page, 'hr_admin');
    await expect(header(page, 'salary')).toBeVisible();
    await expect(cell(page, 'SYN-0001', 'salary')).toHaveText('72,000.00');
    await expect(cell(page, 'SYN-0001', 'salary')).toHaveClass(/cell-readonly/);

    expect(await tryEdit(page, 'SYN-0001', 'salary')).toBe(false);
    expect(await tryEdit(page, 'SYN-0001', 'hireDate')).toBe(false);
    // Positive control: the same gesture opens an editor on an app field.
    expect(await tryEdit(page, 'SYN-0001', 'preferredName')).toBe(true);

    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText([
      'Employees',
      'Uploads',
      'Reports',
    ]);
  });

  test('Editor: cannot edit lastName, no salary column, can edit preferredName', async ({ page }) => {
    await openAs(page, 'editor');
    await expect(header(page, 'salary')).toHaveCount(0);
    expect(await tryEdit(page, 'SYN-0002', 'lastName')).toBe(false);
    expect(await tryEdit(page, 'SYN-0002', 'employeeId')).toBe(false);
    expect(await tryEdit(page, 'SYN-0002', 'preferredName')).toBe(true);
  });

  test('Viewer cannot reach the Uploads page by URL', async ({ page }) => {
    await openAs(page, 'viewer');
    await page.goto('/uploads');
    // A fresh page load resets the dev role to its default, so switch again and re-check the URL.
    await page.getByTestId('dev-role-switcher').selectOption('viewer');
    await expect(page).toHaveURL(/\/unauthorized$/);
  });
});
