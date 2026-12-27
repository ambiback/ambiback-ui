import { expect, test } from '@playwright/test'

// Govee lights a controller drives itself, against the mock on port 8099.
// The tests share one mock device, so each puts back what it changes.
const URL_ = (hash) => `http://127.0.0.1:8099/#/${hash}`
const govee = (page) => page.evaluate(() => fetch('/getgoveelights').then((r) => r.json()))
const light = async (page, slot = 0) => (await govee(page)).lights.find((l) => l.slot === slot)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e')) {
      localStorage.clear()
      sessionStorage.setItem('e2e', '1')
    }
  })
})

test('Hue and Govee share the tab "Lampen" and the page switches between them', async ({ page }) => {
  await page.goto(URL_('light'))
  const nav = page.locator('nav.tabbar')
  await expect(nav.getByRole('link', { name: 'Hue' })).toHaveCount(0)
  await nav.getByRole('link', { name: 'Lampen' }).click()
  await expect(page.getByRole('heading', { name: 'Philips Hue', level: 1 })).toBeVisible()
  await page.getByRole('navigation', { name: 'Art der Lampen' }).getByRole('link', { name: 'Govee' }).click()
  await expect(page.getByRole('heading', { name: 'Govee', level: 1 })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Lampen' })).toHaveAttribute('aria-current', 'page')
  // Firmware without Govee has no such page
  await page.goto('http://127.0.0.1:8089/#/govee')
  await expect(page).toHaveURL(/#\/hue$/)
})

test('a light is found, added, switched and removed', async ({ page }) => {
  await page.goto(URL_('govee'))
  await expect(page.locator('[data-govee="0"]')).toContainText('bekommt Licht')
  await page.getByRole('button', { name: 'Leuchten suchen' }).click()
  await expect(page.locator('[data-found="192.168.1.71"]')).toContainText('schon dabei', { timeout: 10000 })
  await page.getByRole('button', { name: 'Govee H60A1 hinzufügen' }).click()
  const added = page.locator('[data-govee="1"]')
  await expect(added).toContainText('192.168.1.72')
  await added.getByRole('switch').uncheck()
  await expect(added).toContainText('ausgeschaltet')
  await expect.poll(async () => (await light(page, 1)).enabled).toBe(0)
  await added.getByRole('button', { name: 'Govee H60A1 entfernen' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Entfernen' }).click()
  await expect(added).toHaveCount(0)
})

test('an address is checked, and a light that never answers says so', async ({ page }) => {
  await page.goto(URL_('govee'))
  const ip = page.getByRole('textbox', { name: 'IP-Adresse' })
  await ip.fill('192.168.1')
  await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click()
  await expect(page.getByText('Das ist keine gültige IP-Adresse')).toBeVisible()
  await ip.fill('192.168.1.99')
  await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click()
  const silent = page.locator('[data-govee="1"]')
  await expect(silent).toContainText('antwortet nicht')
  await expect(page.getByText(/Prüfe in der App Govee Home/)).toBeVisible()
  await silent.getByRole('button', { name: /entfernen/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Entfernen' }).click()
  await expect(silent).toHaveCount(0)
})

test('segments, sides, direction and one colour are set per light', async ({ page }) => {
  await page.goto(URL_('govee'))
  const setup = page.locator('[data-govee-setup="0"]')
  await setup.locator('summary').click()
  await setup.getByRole('button', { name: 'Oben: ein Segment mehr' }).click()
  await expect.poll(async () => (await light(page)).top).toBe(6)
  await expect(setup.getByTestId('govee-count')).toContainText('Zusammen 16')
  // A side switched off comes back with the segments it had
  await setup.getByRole('button', { name: 'Unten: an' }).click()
  await expect.poll(async () => (await light(page)).bottom).toBe(0)
  await setup.getByRole('button', { name: 'Unten: aus' }).click()
  await expect.poll(async () => (await light(page)).bottom).toBe(5)
  await setup.getByRole('button', { name: 'Start in der Ecke oben links' }).click()
  await expect.poll(async () => (await light(page)).direction).toBe(6)
  await setup.getByText('Eine Farbe', { exact: true }).click()
  await expect.poll(async () => (await light(page)).mode).toBe(1)
  await expect(setup.getByRole('button', { name: /Start in der Ecke/ })).toHaveCount(0)
  await expect(setup.getByRole('spinbutton')).toHaveCount(0)
  await page.evaluate(() => fetch('/setgoveelight?slot=0&mode=0&top=5&direction=7'))
})

test('two bars: segments, swapped sides, upside down and test light', async ({ page }) => {
  await page.goto(URL_('govee'))
  await page.getByRole('button', { name: 'Leuchten suchen' }).click()
  await page.getByRole('button', { name: 'Govee H6056 hinzufügen' }).click({ timeout: 10000 })
  const setup = page.locator('[data-govee-setup="1"]')
  await setup.locator('summary').click()
  await expect(setup.getByRole('radio', { name: 'Zwei Leuchtbalken' })).toBeChecked()
  await expect(setup.getByRole('button', { name: /Start in der Ecke/ })).toHaveCount(0)
  await setup.getByRole('button', { name: 'Ein Segment mehr je Balken' }).click()
  await expect.poll(async () => (await light(page, 1)).barsegments).toBe(7)
  await setup.getByRole('switch', { name: 'Links und rechts tauschen' }).check()
  await expect.poll(async () => (await light(page, 1)).barsswapped).toBe(1)
  await setup.getByRole('switch', { name: 'Rechter Balken steht auf dem Kopf' }).check()
  await expect.poll(async () => (await light(page, 1)).rightflip).toBe(1)
  await setup.getByRole('button', { name: 'Testlicht zeigen' }).click()
  await expect.poll(async () => (await light(page, 1)).test).toBeGreaterThan(0)
  await setup.getByText('Farbe je Segment', { exact: true }).click()
  await expect(setup.getByTestId('govee-count')).toContainText('Zusammen 12')
  await page.evaluate(() => fetch('/deletegoveelight?slot=1'))
})

test('the Govee account gives names and segments, a wrong key says so', async ({ page }) => {
  await page.goto(URL_('govee'))
  const account = page.locator('[data-fold="govee-account"]')
  await account.locator('summary').click()
  await account.getByLabel('Govee-API-Schlüssel').fill('BADKEY-1234')
  await account.getByRole('button', { name: 'Speichern' }).click()
  await expect(account.getByText('Govee hat den Schlüssel abgelehnt')).toBeVisible({ timeout: 10000 })
  const removeKey = async () => {
    await account.getByRole('button', { name: 'Schlüssel entfernen' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Schlüssel entfernen' }).click()
    await expect(account.getByLabel('Govee-API-Schlüssel')).toHaveValue('')
  }
  await removeKey()
  await account.getByLabel('Govee-API-Schlüssel').fill('abcd-1234-efgh')
  await account.getByRole('button', { name: 'Speichern' }).click()
  await expect(account.getByText('Leuchten in deinem Govee-Konto: 4')).toBeVisible({ timeout: 10000 })
  // The light with LAN Control off is named after a search
  await page.getByRole('button', { name: 'Leuchten suchen' }).click()
  await expect(page.getByTestId('govee-missing')).toContainText('Stehlampe Ecke', { timeout: 10000 })
  await expect(page.locator('[data-found="192.168.1.72"]')).toContainText('Deckenlampe')
  await removeKey()
})

test('the Govee page fits on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto(URL_('govee'))
  await page.locator('[data-govee-setup="0"] summary').click()
  await page.waitForTimeout(300)
  const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
  expect(sw).toBeLessThanOrEqual(cw)
})
