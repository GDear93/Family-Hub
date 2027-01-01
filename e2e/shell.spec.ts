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

test('iPad Today: calendar down the left, chores and a list on the right, fitting the screen', async ({ page }, info) => {
  test.skip(info.project.name !== 'ipad-landscape', 'iPad layout only')
  await page.goto('/')
  const tiles = page.getByTestId('today-tiles').locator(':scope > section')
  await expect(tiles).toHaveCount(3)
  const [cal, chores, list] = await Promise.all([0, 1, 2].map(async (i) => (await tiles.nth(i).boundingBox())!))
  const viewport = page.viewportSize()!
  // Calendar runs the full height on the left; the other two stack on the right.
  expect(Math.abs(cal.height - (list.y + list.height - chores.y))).toBeLessThan(2)
  expect(Math.round(chores.x)).toBe(Math.round(list.x))
  expect(chores.x).toBeGreaterThan(cal.x + cal.width - 1)
  expect(cal.width).toBeGreaterThan(chores.width)
  for (const b of [cal, chores, list]) expect(b.y + b.height).toBeLessThanOrEqual(viewport.height + 1)
  // Three days fit across without sideways scrolling.
  await expect(page.getByRole('heading', { name: 'Next three days' })).toBeVisible()
  const grid = page.getByTestId('today-grid')
  expect(await grid.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  // The day headings stay visible when the hours are scrolled.
  const header = page.getByTestId('time-grid-header')
  const before = (await header.boundingBox())!
  await grid.evaluate((el) => (el.scrollTop = el.scrollHeight))
  const after = (await header.boundingBox())!
  expect(Math.abs(after.y - before.y)).toBeLessThan(2)
  await expect(header).toBeInViewport()
  // The side rail is narrow: just the icons and labels.
  const rail = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!
  expect(rail.width).toBeLessThan(110)
  await page.screenshot({ path: 'test-results/ipad-today.png' })
})

test('iPad Today: every layout fits the screen, and the choice is kept', async ({ page }, info) => {
  test.skip(info.project.name !== 'ipad-landscape', 'iPad layout only')
  await page.goto('/')
  const viewport = page.viewportSize()!
  await page.getByRole('button', { name: 'Layout' }).click()
  for (const [name, count] of [['Big left, three right', 4], ['Big top', 3], ['Four equal', 4], ['Two halves', 2], ['Three columns', 3]] as const) {
    await page.getByRole('radio', { name, exact: true }).click()
    const tiles = page.getByTestId('today-tiles').locator(':scope > section')
    await expect(tiles).toHaveCount(count)
    for (let i = 0; i < count; i++) {
      const b = (await tiles.nth(i).boundingBox())!
      expect(b.height).toBeGreaterThan(150)
      expect(b.x + b.width).toBeLessThanOrEqual(viewport.width + 1)
      expect(b.y + b.height).toBeLessThanOrEqual(viewport.height + 1)
    }
  }
  await page.getByLabel('Tile 1').selectOption({ label: 'Meals' })
  await page.getByRole('button', { name: 'Done' }).click()
  await page.reload()
  const first = page.getByTestId('today-tiles').locator(':scope > section').first()
  await expect(first).toHaveAttribute('aria-label', 'Meals')
})
