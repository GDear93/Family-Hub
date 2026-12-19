import { expect, test } from '@playwright/test'

test('Today screen shows the clock', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('clock')).toHaveText(/^\d{2}:\d{2}$/)
})

test('navigation reaches every section', async ({ page }) => {
  await page.goto('/')
  for (const name of ['Calendar', 'Lists', 'Chores', 'Meals', 'Family']) {
    await page.getByRole('link', { name }).locator('visible=true').first().click()
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  }
})

test('deep link to /calendar loads', async ({ page }) => {
  await page.goto('/calendar')
  await expect(page.getByRole('heading', { level: 1, name: 'Calendar' })).toBeVisible()
})

test('PWA manifest is served', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest')
  expect(res.ok()).toBeTruthy()
  expect((await res.json()).display).toBe('standalone')
})
