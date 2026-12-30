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

test('iPad Today: wide calendar on top, chores and a list below, fitting the screen', async ({ page }, info) => {
  test.skip(info.project.name !== 'ipad-landscape', 'iPad layout only')
  await page.goto('/')
  const tiles = page.getByTestId('today-tiles').locator(':scope > section')
  await expect(tiles).toHaveCount(3)
  const [cal, chores, list] = await Promise.all([0, 1, 2].map(async (i) => (await tiles.nth(i).boundingBox())!))
  const viewport = page.viewportSize()!
  // Calendar spans both columns; the other two sit side by side underneath.
  expect(Math.abs(cal.width - (list.x + list.width - chores.x))).toBeLessThan(2)
  expect(Math.round(chores.y)).toBe(Math.round(list.y))
  expect(chores.y).toBeGreaterThan(cal.y + cal.height - 1)
  for (const b of [cal, chores, list]) {
    expect(b.y + b.height).toBeLessThanOrEqual(viewport.height + 1)
    expect(b.height).toBeGreaterThan(viewport.height / 3)
  }
  // Four days fit across without sideways scrolling.
  const grid = page.getByTestId('today-grid')
  await expect(page.getByRole('heading', { name: 'Next four days' })).toBeVisible()
  const overflow = await grid.evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(overflow).toBeLessThanOrEqual(1)
  // The side rail is narrow: just the icons and labels.
  const rail = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!
  expect(rail.width).toBeLessThan(110)
  await page.screenshot({ path: 'test-results/ipad-today.png' })
})
