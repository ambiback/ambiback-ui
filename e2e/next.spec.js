import { expect, test } from '@playwright/test'

const URL = (port, hash = 'light') => `http://127.0.0.1:${port}/#/${hash}`
const params = (page) => page.evaluate(() => fetch('/getparamatersasjson').then((r) => r.json()))

test.beforeEach(async ({ page }) => {
  // Every test starts in a clean browser: the wizard has not run, no pulse notice seen.
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e')) {
      localStorage.clear()
      sessionStorage.setItem('e2e', '1')
    }
  })
})

test('Ambient works on a camera device', async ({ page }) => {
  await page.goto(URL(8088))
  await page.getByRole('button', { name: /Ambient/ }).click()
  await expect(page.getByRole('button', { name: /Ambient/ })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Feuer' }).click()
  await expect.poll(async () => (await params(page)).ambientpreset).toBe('1')
  expect((await params(page)).ledmode).toBe('2')
})

test('the light page puts what the mode needs first', async ({ page }) => {
  await page.goto(URL(8088))
  await page.getByRole('button', { name: /^Kamera/ }).click()
  // Camera mode: colour strength is open, colours and scenes are folded away.
  await expect(page.getByRole('radiogroup', { name: 'Farbstärke' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Feuer' })).toBeHidden()
  await page.getByText('Farbe und Szenen', { exact: true }).click()
  await page.getByRole('button', { name: 'Feuer' }).click()
  await expect.poll(async () => (await params(page)).ledmode).toBe('2')
  // Ambient mode: scenes open, colour strength folded.
  await expect(page.getByRole('heading', { name: 'Farbe und Szenen', level: 2 })).toBeVisible()
  await expect(page.getByRole('radiogroup', { name: 'Farbstärke' })).toBeHidden()
})

test('the connection lists devices by name and the device page stays short in Easy', async ({ page }) => {
  await page.goto(URL(8088, 'camera'))
  await expect(page.getByRole('radio', { name: /^Sendet an LED Leiste/ })).toBeVisible()
  // Camera controllers are left out in Easy; old firmware without a type stays.
  await expect(page.getByRole('radio', { name: /^Sendet an Langsam/ })).toHaveCount(0)
  await expect(page.getByRole('radio', { name: /^Sendet an Alte Firmware/ })).toBeVisible()
  await expect(page.getByText(/Kamera-Controller ausgeblendet/)).toBeVisible()
  await expect(page.getByText('127.0.0.1:8089', { exact: true })).toBeVisible()
  await page.goto(URL(8088, 'device'))
  await expect(page.getByRole('heading', { name: 'Einrichtung und Neustart' })).toBeVisible()
  await expect(page.getByText('Führt noch einmal durch Name, Kamera, LEDs und Farbtest.')).toBeVisible()
  await expect(page.getByText(/^Geräteschlüssel/)).toHaveCount(0)
  await page.getByRole('switch', { name: /Alle Einstellungen zeigen/ }).check()
  await expect(page.getByText(/^Geräteschlüssel/)).toBeVisible()
  // Advanced lists the camera controllers too.
  await page.goto(URL(8088, 'camera'))
  await expect(page.getByRole('radio', { name: /^Sendet an Langsam/ })).toBeVisible()
})

test('old routes lead to the new pages', async ({ page }) => {
  await page.goto('http://127.0.0.1:8088/#/setup')
  await expect(page).toHaveURL(/#\/tv$/)
  await expect(page.getByRole('heading', { name: 'Fernseher', level: 1 })).toBeVisible()
  // The legacy camera page was the TV setup: devices without a camera land there.
  await page.goto('http://127.0.0.1:8089/#/camera')
  await expect(page).toHaveURL(/#\/tv$/)
})

test('mode and brightness are visible without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto(URL(8088))
  await expect(page.getByRole('button', { name: /Kamera/ })).toBeInViewport()
  await expect(page.getByRole('slider', { name: 'Helligkeit' })).toBeInViewport()
})

test('no horizontal scrolling at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  for (const hash of ['light', 'tv', 'camera', 'device', 'wizard']) {
    await page.goto(URL(8088, hash))
    await page.waitForTimeout(300)
    const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
    expect(sw, hash).toBeLessThanOrEqual(cw)
  }
})

async function runWizard(page, port, { camera, detect }) {
  await page.goto(URL(port))
  await page.getByRole('link', { name: 'Einrichtung starten' }).click()
  await expect(page.getByRole('heading', { name: 'Name' })).toBeVisible()
  await page.getByRole('button', { name: 'Weiter' }).click()
  if (!camera) {
    await expect(page.getByRole('heading', { name: 'LEDs' })).toBeVisible()
    await page.getByRole('button', { name: 'Weiter' }).click()
  }
  if (camera) {
    await expect(page.getByRole('heading', { name: 'Kamera' })).toBeVisible()
    if (detect === 'ok') {
      await page.getByRole('button', { name: 'Ecken automatisch finden' }).click()
      await expect(page.getByText('Ecken gefunden')).toBeVisible({ timeout: 10000 })
    } else if (detect === 'fail') {
      await page.getByRole('button', { name: 'Ecken automatisch finden' }).click()
      await expect(page.getByText('Die Ecken wurden nicht gefunden')).toBeVisible({ timeout: 10000 })
    } else if (detect === 'missing') {
      await expect(page.getByText('braucht eine neuere Firmware')).toBeVisible()
    }
    await page.getByRole('button', { name: 'Weiter' }).click()
  }
  await expect(page.getByRole('heading', { name: 'Ziel' })).toBeVisible()
  await page.getByRole('button', { name: 'Weiter' }).click()
  // A camera asks for the LEDs after the target, as it drives them itself here.
  if (camera) {
    await expect(page.getByRole('heading', { name: 'LEDs' })).toBeVisible()
    await page.getByRole('button', { name: 'Weiter' }).click()
  }
  await expect(page.getByRole('heading', { name: 'Farbtest' })).toBeVisible()
  await page.getByRole('button', { name: 'Rot' }).click()
  await page.getByRole('button', { name: 'Weiter' }).click()
  await expect(page.getByRole('heading', { name: 'Eingerichtet' })).toBeVisible()
  await page.getByRole('button', { name: 'Fertig' }).click()
  await expect(page).toHaveURL(/#\/light$/)
  await expect(page.getByRole('link', { name: 'Einrichtung starten' })).toHaveCount(0)
}

test('wizard with camera and detection', async ({ page }) => {
  await runWizard(page, 8088, { camera: true, detect: 'ok' })
  expect((await params(page)).camerapoint[0]).toEqual({ x: '19', y: '23' })
})

test('wizard without camera', async ({ page }) => {
  await runWizard(page, 8089, { camera: false })
})

test('wizard when detection fails', async ({ page }) => {
  await runWizard(page, 8094, { camera: true, detect: 'fail' })
})

test('wizard on firmware without /camdetect', async ({ page }) => {
  await runWizard(page, 8092, { camera: true, detect: 'missing' })
})

test('the pulse notice comes once', async ({ page }) => {
  await page.goto(URL(8089))
  await page.getByRole('button', { name: '40 Hz Blau' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Szene starten' }).click()
  await page.getByRole('button', { name: '34 Hz Rot' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect.poll(async () => (await params(page)).ambientpreset).toBe('14')
})

test('search opens an Advanced setting on another page', async ({ page }) => {
  await page.goto(URL(8088))
  await page.getByRole('button', { name: 'Einstellungen suchen' }).click()
  await page.getByRole('searchbox').fill('kontrast')
  await page.getByRole('button', { name: /^Kontrast/ }).click()
  await expect(page).toHaveURL(/#\/camera$/)
  await expect(page.getByRole('spinbutton', { name: 'Kontrast' })).toBeFocused()
})

test('changing the picture edge switches its preset to custom and keeps the other value', async ({ page }) => {
  await page.goto(URL(8088, 'camera'))
  await page.evaluate(() => localStorage.setItem('ambiback.next.advanced', '1'))
  await page.reload()
  await page.getByText('Bildbereich und Farbsektoren').click()
  const box = page.getByRole('spinbutton', { name: 'Genutzter Rand waagerecht (%)' })
  await box.fill('20')
  await box.press('Enter')
  await expect.poll(async () => (await params(page)).caminnerhori).toBe('0.2')
  const p = await params(page)
  expect(p.caminnerpreset).toBe('999')
  expect(p.caminnervert).toBe('0.15')
  await page.getByRole('button', { name: 'Auf Standard zurücksetzen', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Zurücksetzen' }).click()
  await expect.poll(async () => (await params(page)).caminnerpreset).toBe('3')
  expect((await params(page)).caminnerhori).toBe('0.15')
})

test('switching devices from the top bar', async ({ page }) => {
  await page.goto(URL(8088))
  await page.getByRole('button', { name: 'Gerät wechseln' }).click()
  const row = page.getByRole('link', { name: /LED Leiste/ })
  await expect(row).toHaveAttribute('href', /[?&]device=127\.0\.0\.1(%3A|:)8089/)
  await row.click()
  await expect(page.getByText('LED Leiste').first()).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('ambiback.deviceBaseUrl'))).toBe('http://127.0.0.1:8089')
})

test('a claimed device asks for the key where it is needed', async ({ page }) => {
  await page.goto(URL(8091, 'device'))
  await page.evaluate(() => localStorage.setItem('ambiback.next.advanced', '1'))
  await page.reload()
  await page.getByText('Fehlersuche und WPS').click()
  await page.getByRole('switch', { name: 'Debug über USB/Seriell' }).click()
  await expect(page.getByRole('dialog', { name: 'Geräteschlüssel nötig' })).toBeVisible()
  await page.getByLabel('Geräteschlüssel', { exact: true }).fill('test-key')
  await page.getByRole('button', { name: 'Speichern und wiederholen' }).click()
  await expect.poll(async () => (await params(page)).debugserial).toBe('1')
})

test('intensity levels and gain sit next to the brightness', async ({ page }) => {
  await page.goto(URL(8089))
  await page.getByRole('radio', { name: 'Hell', exact: true }).check()
  await expect.poll(async () => String((await params(page)).colorvaluegain)).toBe('150')
  expect(String((await params(page)).brightnesspreset)).toBe('4')
  const gain = page.getByRole('slider', { name: 'Verstärkung' })
  // Above ×1 the gain amplifies: the value says so and the slider takes the warn colour
  await expect(page.getByText('×1,5 · verstärkt', { exact: true })).toBeVisible()
  await expect(gain).toHaveClass(/is-boost(?!-)/)
  // Moving the gain makes the level "Eigene Werte" and keeps the new gain.
  await gain.focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(async () => String((await params(page)).colorvaluegain)).toBe('155')
  expect(String((await params(page)).brightnesspreset)).toBe('999')
  await expect(page.getByRole('radio', { name: 'Eigene Werte' })).toBeChecked()
  // Its reset goes back to ×1 (the firmware default), as custom value
  await page.getByRole('button', { name: 'Verstärkung auf Standard zurücksetzen (×1,0)' }).click()
  await expect.poll(async () => String((await params(page)).colorvaluegain)).toBe('100')
  await expect(page.getByText('×1,0', { exact: true })).toBeVisible()
  await expect(gain).not.toHaveClass(/is-boost/)
  // The raw brightness is gone from the details.
  await expect(page.getByText('Helligkeit (Rohwert)')).toHaveCount(0)
})

test('a development build newer than the latest release is not offered a downgrade', async ({ page }) => {
  await page.goto(URL(8096, 'device'))
  await expect(page.getByText('Installiert ist eine neuere Version als die neueste veröffentlichte (0.5.245).')).toBeVisible()
  await expect(page.getByRole('button', { name: /aktualisieren$/ })).toHaveCount(0)
  await page.getByRole('switch', { name: /Alle Einstellungen zeigen/ }).check()
  const back = page.getByRole('button', { name: 'Auf 0.5.245 zurückgehen' })
  await expect(back).toBeVisible()
  await expect(back).not.toHaveClass(/btn-primary/)
})

test('firmware update asks first and shows progress', async ({ page }) => {
  await page.goto(URL(8088, 'device'))
  await page.getByRole('button', { name: 'Auf 0.5.245 aktualisieren' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Aktualisieren' }).click()
  await expect(page.getByText('Update fertig. Das Gerät startet neu')).toBeVisible({ timeout: 10000 })
})

test('firmware versions come from the catalog with their release notes', async ({ page }) => {
  await page.goto(URL(8088, 'device'))
  const list = page.getByRole('group', { name: 'Veröffentlichte Versionen' })
  await expect(list.getByRole('radio')).toHaveCount(3) // 0.5.250 is for another device
  await expect(list.getByRole('radio', { name: /0\.5\.245.*neueste/ })).toBeChecked()

  await page.getByRole('button', { name: 'Änderungen in 0.5.245' }).click()
  const notes = page.getByRole('dialog', { name: 'Änderungen in 0.5.245' })
  await expect(notes.getByRole('listitem')).toHaveCount(2)
  await expect(notes.getByRole('link', { name: '#31' })).toHaveAttribute('href', 'https://github.com/ambiback/ambiback-firmware/pull/31')
  await expect(notes.getByRole('link', { name: 'Release auf GitHub ansehen' })).toBeVisible()
  await notes.getByRole('button', { name: 'Schließen' }).click()
  await expect(notes).toHaveCount(0)

  // An older version: go back, with a note that it asks the old server again
  await list.getByRole('radio', { name: /0\.5\.231/ }).check()
  await expect(page.getByText('Versionen vor 0.5.236 suchen Updates noch auf dem alten Server')).toBeVisible()
  await page.getByRole('button', { name: 'Auf 0.5.231 zurückgehen' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Aktualisieren' }).click()
  await expect(page.getByText('Update fertig. Das Gerät startet neu')).toBeVisible({ timeout: 10000 })
})

test('pairing a Hue bridge and choosing zones', async ({ page }) => {
  await page.goto(URL(8088, 'hue'))
  await page.getByRole('switch', { name: 'Philips Hue verwenden' }).click()
  await page.getByLabel('Adresse der Bridge').fill('127.0.0.1:8095')
  await page.getByRole('button', { name: 'Koppeln' }).click()
  await expect(page.getByText('Verbunden mit der Bridge')).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Stehlampe verwenden' })).toBeVisible()
  await expect(page.getByRole('switch', { name: /Flur/ })).toHaveCount(0)
  // 20 colour lights in the bridge's rooms; before setup every room is open.
  await expect(page.getByRole('switch', { name: /^(?!Philips).* verwenden$/ })).toHaveCount(20)
  await expect(page.getByRole('button', { name: /^Wohnzimmer/ })).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByText('0 von 20 Lampen in Verwendung')).toBeVisible()

  // Use a light and pick a zone in its sheet.
  await page.getByRole('switch', { name: 'Stehlampe verwenden' }).click()
  await page.getByRole('button', { name: 'Stehlampe einstellen' }).click()
  const sheet = page.getByRole('dialog', { name: 'Stehlampe' })
  await sheet.getByRole('button', { name: 'Bereich 1 (Oben)' }).click()
  await sheet.getByRole('button', { name: 'Fertig' }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByText('Bereiche 1')).toBeVisible()
  await expect(page.getByText('1 von 20 Lampen in Verwendung')).toBeVisible()
  const settings = await page.evaluate(() => fetch('/controllersettings_hue.js?id=00:17:88:01:00:aa:bb:01-0b').then((r) => r.text()))
  expect(settings).toContain('.enabled = true')
  expect(settings).toContain('.zones[0] = true')

  // After a reload only rooms with used lights are open; the search finds lights in closed rooms.
  await page.reload()
  await expect(page.getByRole('button', { name: /^Wohnzimmer/ })).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('button', { name: /^Küche/ })).toHaveAttribute('aria-expanded', 'false')
  await page.getByPlaceholder('Lampe suchen').fill('küche')
  await expect(page.getByRole('switch', { name: /^(?!Philips).* verwenden$/ })).toHaveCount(2)

  // Blink goes straight to the bridge.
  await page.getByRole('button', { name: 'Küche Decke blinken lassen' }).click()
  await expect(page.getByText('Die Lampe hat kurz geblinkt.')).toBeVisible()
  expect(await page.evaluate(() => fetch('http://127.0.0.1:8095/blinks').then((r) => r.json()))).toEqual(['12'])
})

test('a device page loads the UI through device.js and talks to that device', async ({ page }) => {
  // Loader on the LED mock, UI files from the camera mock (standing in for GitHub Pages).
  await page.goto('http://127.0.0.1:8089/ui?ui=http://127.0.0.1:8088')
  await expect(page.getByText('LED Leiste').first()).toBeVisible()
  await expect(page.getByText('Verbunden')).toBeVisible()
  expect(await page.evaluate(() => window.__AMBIBACK_SAME_ORIGIN__)).toBe(true)
})

test('the device page offers the basic page when the UI cannot load', async ({ page }) => {
  await page.goto('http://127.0.0.1:8089/ui?ui=http://127.0.0.1:1')
  await expect(page.getByRole('link', { name: 'Open the basic page' })).toBeVisible({ timeout: 12000 })
})

test('the preview address /next/ forwards to the UI', async ({ page }) => {
  await page.goto('http://127.0.0.1:8088/next/?x=1#/tv')
  await expect(page).toHaveURL('http://127.0.0.1:8088/?x=1#/tv')
})

test('the bridge offers Ambient scenes and solid colours', async ({ page }) => {
  await page.goto(URL(8090))
  await expect(page.getByRole('button', { name: /Ambient/ })).toBeVisible()
  // The bridge shows the picture, so colours and scenes are folded away below.
  await page.getByText('Farbe und Szenen', { exact: true }).click()
  await expect(page.getByText(/Feste Farben gehen auf der Bridge erst ab/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Rot', exact: true }).click()
  await expect.poll(async () => (await params(page)).ledmode).toBe('2')
  await expect(page.getByRole('button', { name: 'Rot', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Feuer' }).click()
  await expect.poll(async () => (await params(page)).ambientpreset).toBe('1')
  expect((await params(page)).ledmode).toBe('2')
})

test('devices without a camera do not mention one in the setup', async ({ page }) => {
  await page.goto(URL(8090, 'device'))
  await expect(page.getByText('Führt noch einmal durch Name, LEDs und Farbtest.')).toBeVisible()
})

test('the bridge has no TV tab and shows its picture layout on the Hue page', async ({ page }) => {
  await page.goto(URL(8090, 'light'))
  const nav = page.getByRole('navigation')
  await expect(nav.getByRole('link', { name: 'Hue' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Fernseher' })).toHaveCount(0)
  await nav.getByRole('link', { name: 'Hue' }).click()
  await expect(page.getByRole('heading', { name: 'Bildaufteilung', level: 2 })).toBeVisible()
  await expect(page.getByText(/in 12 Bereiche auf/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Bereiche je Lampe auf der Hue-Seite wählen' })).toHaveCount(0)
  // Old links to the TV page land on Hue; the relay target is under Device.
  await page.goto(URL(8090, 'tv'))
  await expect(page).toHaveURL(/#\/hue$/)
  await expect(nav.getByRole('link', { name: 'Hue' })).toHaveAttribute('aria-current', 'page')
  await page.goto(URL(8090, 'device'))
  await expect(page.getByRole('heading', { name: 'Verbindung', level: 2 })).toBeVisible()
})

test('LED devices show Hue as its own tab next to the TV', async ({ page }) => {
  await page.goto(URL(8089, 'hue'))
  const nav = page.getByRole('navigation')
  await expect(nav.getByRole('link', { name: 'Fernseher' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Hue' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'Bildaufteilung' })).toHaveCount(0)
  await page.goto(URL(8089, 'device'))
  await expect(page.getByRole('link', { name: /Philips Hue/ })).toHaveCount(0)
})

test('LED devices keep the TV page title without the bridge hint', async ({ page }) => {
  await page.goto(URL(8089, 'tv'))
  await expect(page.getByRole('heading', { name: 'LEDs am Fernseher', level: 2 })).toBeVisible()
  await expect(page.getByTestId('bridge-layout-hint')).toHaveCount(0)
})

test('a camera has its own tab; the TV tab only while it drives the LEDs itself', async ({ page }) => {
  await page.goto(URL(8088, 'camera'))
  const nav = page.getByRole('navigation')
  await expect(nav.getByRole('link', { name: 'Kamera' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'Kamerabild und Ecken', level: 2 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'LEDs am Fernseher' })).toHaveCount(0)
  // Driving its own LEDs: the TV tab holds the LED layout and nothing of the camera.
  await expect(page.getByTestId('layout-own')).toBeVisible()
  await nav.getByRole('link', { name: 'Fernseher' }).click()
  await expect(page.getByRole('heading', { name: 'LEDs am Fernseher', level: 2 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Kamerabild und Ecken' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Verbindung' })).toHaveCount(0)
  // Sending to another device: the camera takes that device's layout, the TV tab goes.
  await nav.getByRole('link', { name: 'Kamera' }).click()
  await page.getByRole('radio', { name: /^Sendet an LED Leiste/ }).click()
  await expect(nav.getByRole('link', { name: 'Fernseher' })).toHaveCount(0)
  await expect(page.getByTestId('layout-from-target')).toBeVisible()
  await expect.poll(async () => (await params(page)).ambibackrelayto).not.toBe('')
  await page.goto(URL(8088, 'tv'))
  await expect(page).toHaveURL(/#\/camera$/)
  // Back to its own LEDs.
  await page.getByRole('radio', { name: 'Dieses Gerät treibt die LEDs' }).click()
  await expect(nav.getByRole('link', { name: 'Fernseher' })).toBeVisible()
  await expect.poll(async () => (await params(page)).ambibackrelayto).toBe('')
})

test('the live status shows what each device has and keeps a history', async ({ page }) => {
  // LED controller: Live is a tab of its own; it asks every 5 s unless set faster.
  await page.goto(URL(8089, 'device'))
  await page.getByRole('navigation').getByRole('link', { name: 'Live' }).click()
  await expect(page).toHaveURL(/#\/live$/)
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Live' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { name: 'Live-Status', level: 1 })).toBeVisible()
  await expect(page.getByText('Live, alle 5 s')).toBeVisible()
  await page.getByRole('combobox', { name: 'Aktualisieren' }).selectOption('2')
  await expect(page.getByText('Live, alle 2 s')).toBeVisible()
  await expect(page.getByTestId('live-headline')).toContainText('Video läuft')
  await expect(page.getByRole('heading', { name: 'Empfangen', level: 3 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Kamera-FPS', level: 3 })).toHaveCount(0)
  await expect(page.locator('[data-metric="netfps"] .live-line')).toHaveAttribute('d', /L/, { timeout: 7000 })
  // Pausing stops the samples.
  await page.getByRole('button', { name: 'Anhalten' }).click()
  await expect(page.getByText('Angehalten')).toBeVisible()
  const d = await page.locator('[data-metric="netfps"] .live-line').getAttribute('d')
  await page.waitForTimeout(1500)
  expect(await page.locator('[data-metric="netfps"] .live-line').getAttribute('d')).toBe(d)

  // Camera: camera frames, no received frames; picture values only in Advanced.
  await page.goto(URL(8088, 'live'))
  await expect(page.getByTestId('live-headline')).toContainText('Kamera liefert')
  await expect(page.getByRole('heading', { name: 'Kamera-FPS', level: 3 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Empfangen', level: 3 })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Belichtung', level: 3 })).toHaveCount(0)

  // Bridge: output and Hue updates.
  await page.goto(URL(8090, 'live'))
  await expect(page.getByTestId('live-headline')).toContainText('Hue')
  await expect(page.getByRole('heading', { name: 'LED-FPS', level: 3 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Hue-FPS', level: 3 })).toBeVisible()
})

test('the live video of a camera controller runs only while it is switched on', async ({ page }) => {
  const videos = []
  page.on('request', (r) => { if (r.url().includes('/cam.mjpeg')) videos.push(r.url()) })
  // Advanced shows a second preview on the page: both share one connection
  await page.addInitScript(() => localStorage.setItem('ambiback.next.advanced', '1'))
  await page.goto(URL(8088, 'camera'))
  const picture = page.locator('.corners-box > img')
  await expect(picture).toBeVisible()
  await expect(page.locator('.tuning-preview')).toBeVisible()
  expect(videos).toEqual([])
  await page.getByRole('switch', { name: /^Live-Video/ }).click()
  await expect(page.getByText('Live-Bild der Kamera')).toHaveCount(2)
  const shown = await picture.getAttribute('src')
  await expect.poll(() => picture.getAttribute('src')).not.toBe(shown)
  expect(videos).toHaveLength(1)
  await page.getByRole('switch', { name: /^Live-Video/ }).click()
  await expect(page.getByText('Live-Bild der Kamera')).toHaveCount(0)
  await expect(page.locator('.corners').getByRole('button', { name: 'Neues Bild' })).toBeVisible()
})

test('moving a TV corner shows it enlarged', async ({ page }) => {
  await page.goto(URL(8088, 'camera'))
  await expect(page.locator('.corners-box > img')).toBeVisible()
  const loupe = page.getByTestId('corner-loupe')
  await expect(loupe).toHaveCount(0)
  const corner = page.getByRole('button', { name: /^Ecke unten rechts/ })
  await corner.scrollIntoViewIfNeeded()
  const b = await corner.boundingBox()
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2 - 20, b.y + b.height / 2 - 10)
  await expect(loupe).toBeVisible()
  // The corner lies in the middle of the enlarged view, which does not cover it
  const l = await loupe.boundingBox()
  const box = await page.locator('.corners-box').boundingBox()
  expect(l.x).toBeGreaterThanOrEqual(box.x - 1)
  expect(l.x + l.width).toBeLessThanOrEqual(box.x + box.width + 1)
  await page.mouse.up()
  await expect(loupe).toHaveCount(0)
  // With the keyboard too, until the corner is left
  await corner.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(loupe).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(loupe).toHaveCount(0)
})

test('on a wide screen the camera picture does not slide over the values below', async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 1000 })
  await page.addInitScript(() => localStorage.setItem('ambiback.next.advanced', '1'))
  await page.goto(URL(8088, 'camera'))
  // Both pictures of the page arrive, although the camera gives out one per second
  for (const box of ['.corners-box', '.tuning-preview']) {
    await expect.poll(() => page.locator(`${box} > img`).evaluate((i) => i.naturalWidth)).toBeGreaterThan(0)
  }
  // All groups open: the page is long enough to scroll past the picture
  await page.locator('.tuning-groups details').evaluateAll((all) => all.forEach((d) => { d.open = true }))
  const tuning = page.locator('section[aria-labelledby="tuning-h"]')
  await tuning.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 100))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200)
  const left = await page.locator('.col-main').boundingBox()
  const below = await tuning.boundingBox()
  expect(left.y + left.height).toBeLessThanOrEqual(below.y + 1)
})

test('the TV of the light page shows what a camera controller sees', async ({ page }) => {
  const videos = []
  page.on('request', (r) => { if (r.url().includes('/cam.mjpeg')) videos.push(r.url()) })
  await page.goto(URL(8088))
  const modes = page.getByRole('group', { name: 'Modus' })
  await modes.getByRole('button', { name: /^Kamera/ }).click()
  const tv = page.getByRole('img', { name: 'Das Fernsehbild, wie die Kamera es sieht' })
  await expect(tv).toBeVisible()
  await expect(tv).toHaveAttribute('style', /matrix3d/)
  // Single pictures renew themselves, without a video
  const first = await tv.getAttribute('src')
  await expect.poll(() => tv.getAttribute('src'), { timeout: 9000 }).not.toBe(first)
  expect(videos).toEqual([])
  await page.getByRole('switch', { name: /^Live-Video/ }).click()
  await expect.poll(() => videos.length).toBe(1)
  await expect(tv).toBeVisible()
  // Another mode: no picture of the camera
  await modes.getByRole('button', { name: /Ambient/ }).click()
  await expect(tv).toHaveCount(0)
  await expect(page.getByRole('switch', { name: /^Live-Video/ })).toHaveCount(0)
})
