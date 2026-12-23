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

test('iPad Today: four tiles in a 2×2 that fits the screen', async ({ page }, info) => {
  test.skip(info.project.name !== 'ipad-landscape', 'iPad layout only')
  await page.goto('/')
  const tiles = page.getByTestId('today-tiles').locator(':scope > section')
  await expect(tiles).toHaveCount(4)
  const boxes = await Promise.all([0, 1, 2, 3].map(async (i) => (await tiles.nth(i).boundingBox())!))
  const xs = new Set(boxes.map((b) => Math.round(b.x)))
  const ys = new Set(boxes.map((b) => Math.round(b.y)))
  expect(xs.size).toBe(2)
  expect(ys.size).toBe(2)
  const viewport = page.viewportSize()!
  for (const b of boxes) {
    expect(b.y + b.height).toBeLessThanOrEqual(viewport.height + 1)
    expect(b.height).toBeGreaterThan(viewport.height / 3) // each roughly a quarter of the screen
  }
  await page.screenshot({ path: 'test-results/ipad-today.png' })
})
