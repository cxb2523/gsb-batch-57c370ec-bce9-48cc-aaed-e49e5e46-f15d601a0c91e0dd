import { expect, test } from '@playwright/test';
import { watch } from './charts';

const chart = '[data-example] .chart';

test('/examples/keyboard-table steps along x with the keys and shows the values as a table', async ({
  page,
}) => {
  const errors = watch(page);
  await page.goto('/examples/keyboard-table');
  const group = page.locator(`${chart} [role="group"][aria-roledescription="chart"]`);
  await group.focus();
  await page.keyboard.press('ArrowRight');
  const live = page.locator(`${chart} [aria-live]`);
  await expect(live.locator('div')).toHaveText(['2026-11-01', /^api: \d+$/, /^web: \d+$/, /^jobs: \d+$/]);
  await page.keyboard.press('End');
  await expect(live.locator('div').first()).toHaveText('2026-11-30');

  const button = page.locator(chart).getByRole('button', { name: 'View data' });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(`${chart} table tbody tr`)).toHaveCount(30);
  await expect(page.locator(`${chart} table thead th`)).toHaveText(['date', 'api', 'web', 'jobs']);
  expect(errors).toEqual([]);
});

test('/examples/line-labels names its series by label, and by field with the labels off', async ({
  page,
}) => {
  const errors = watch(page);
  await page.goto('/examples/line-labels');
  const entries = page.locator(`${chart} [aria-pressed]`);
  await expect(entries).toHaveText(['API calls', 'Page views', 'Background jobs']);
  await page.getByLabel('Labels').uncheck();
  await expect(entries).toHaveText(['api', 'web', 'jobs']);
  expect(errors).toEqual([]);
});

test('/examples/pie-center writes the total in its own colour and font over a muted caption, or on one line', async ({
  page,
}) => {
  const errors = watch(page);
  await page.goto('/examples/pie-center');
  const value = page.locator(chart).getByText('1,000', { exact: true });
  const caption = page.locator(chart).getByText('visits', { exact: true });
  await expect(value).toBeVisible();
  await expect(caption).toBeVisible();
  await expect(value).toHaveCSS('color', 'rgb(8, 145, 178)');
  await expect(value).toHaveCSS('font-family', 'Georgia, serif');
  await expect(caption).toHaveCSS('color', 'rgb(136, 136, 136)');
  await page.getByLabel('Centre').selectOption('one line');
  await expect(page.locator(chart).getByText('1000 visits', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('/examples/bar-locale writes its ticks in the locale picked', async ({ page }) => {
  const errors = watch(page);
  await page.goto('/examples/bar-locale');
  const plot = page.locator(chart);
  await expect(plot.getByText('10.000', { exact: true })).toBeVisible();
  await page.getByLabel('Locale').selectOption('fr-FR');
  await expect(plot.getByText(/^10\s000$/)).toBeVisible();
  await page.getByLabel('Locale').selectOption('none');
  await expect(plot.getByText('10000', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
