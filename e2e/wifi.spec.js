import { expect, test } from '@playwright/test'

// Another Wi-Fi network with a way back, against the mock on port 8099.
test('a wrong password leads back, a right one keeps the old network as backup', async ({ page }) => {
  await page.goto('http://127.0.0.1:8099/#/device')
  const card = page.locator('[data-fold="wifi"]')
  await card.locator('summary').click()
  await expect(card).toContainText('Verbunden mit Heimnetz')
  await card.getByRole('button', { name: 'WLANs suchen' }).click()
  const list = card.getByLabel('Gefundene WLANs')
  await expect(list.locator('option')).toHaveCount(4)
  await list.selectOption('Arbeitszimmer')
  await card.getByRole('button', { name: 'Verbinden', exact: true }).click()
  await expect(card).toContainText('8 bis 63 Zeichen')

  const connect = async (password) => {
    await card.getByLabel('WLAN-Passwort').fill(password)
    const sent = page.waitForRequest((r) => r.url().includes('/setwifi'))
    await card.getByRole('button', { name: 'Verbinden', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Verbinden' }).click()
    const req = await sent
    expect(req.method()).toBe('POST')
    expect(req.url()).not.toContain(password)
  }
  await connect('wrongpass')
  await expect(card).toContainText('wieder mit Heimnetz verbunden', { timeout: 15000 })
  await expect(card).toContainText('stimmt das Passwort nicht')
  await connect('richtiges-passwort')
  await expect(card).toContainText('Verbunden mit Arbeitszimmer. Heimnetz bleibt als Reserve gespeichert.', { timeout: 15000 })
  await expect(card.getByLabel('WLAN-Passwort')).toHaveValue('')
  // Back with the saved password
  await card.getByRole('button', { name: 'Zu Heimnetz wechseln' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Verbinden' }).click()
  await expect(card).toContainText('Verbunden mit Heimnetz. Arbeitszimmer bleibt', { timeout: 15000 })
})

test('older firmware has no such card', async ({ page }) => {
  await page.goto('http://127.0.0.1:8088/#/device')
  await expect(page.getByRole('heading', { name: 'Gerät', level: 1 })).toBeVisible()
  await expect(page.locator('[data-fold="wifi"]')).toHaveCount(0)
})
