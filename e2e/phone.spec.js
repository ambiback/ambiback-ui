// A phone running the app "AmbiBack Cam" (mock ports 8097, and 8098 with device key "test1234").
import { expect, test } from '@playwright/test'

const URL = (port, hash = 'light') => `http://127.0.0.1:${port}/#/${hash}`
const params = (page) => page.evaluate(() => fetch('/getparamatersasjson').then((r) => r.json()))
const lamps = (page, key = '') => page.evaluate((k) => fetch(`/getreceivers${k ? `?claimkey=${k}` : ''}`).then((r) => r.json()), key)

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e')) {
      localStorage.clear()
      sessionStorage.setItem('e2e', '1')
    }
  })
})

test('a phone shows only what it can do', async ({ page }) => {
  const failed = []
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().includes('favicon')) failed.push(`${r.status()} ${r.url()}`)
  })
  await page.goto(URL(8097))
  // Light: off and camera only, brightness, soft transitions; no Ambient, no presets, no setup wizard.
  const nav = page.getByRole('navigation', { name: 'Bereiche' })
  await expect(nav.getByRole('link')).toHaveText(['Licht', 'Kamera', 'Lampen', 'Live', 'Gerät'])
  const modes = page.getByRole('group', { name: 'Modus' }).getByRole('button')
  await expect(modes).toHaveCount(2)
  await expect(modes.nth(0)).toContainText('Aus')
  await expect(modes.nth(1)).toContainText('Kamera')
  await expect(page.getByRole('slider', { name: 'Helligkeit', exact: true })).toBeVisible()
  await expect(page.getByText('Leuchtkraft')).toHaveCount(0)
  await expect(page.getByText('Farbe und Szenen')).toHaveCount(0)
  await expect(page.getByText('Gerät einrichten')).toHaveCount(0)
  await expect(page.getByTestId('session-left')).toContainText('Kostenloser Modus')
  await expect(page.getByTestId('session-left')).not.toContainText('Die Zeit steht')
  await modes.nth(0).click()
  await expect.poll(async () => (await params(page)).ledmode).toBe('0')
  await modes.nth(1).click()
  await expect.poll(async () => (await params(page)).ledmode).toBe('3')
  const soft = page.getByRole('slider', { name: 'Weiche Übergänge' })
  await soft.focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await params(page)).phonesmoothing).toBe('31')

  // Camera: picture, corners, the phone's settings in the cards of its app; none of the
  // firmware's tuning, also in Advanced.
  await page.goto(URL(8097, 'camera'))
  await expect(page.getByRole('img', { name: 'Kamerabild mit den Ecken des Fernsehers' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ecken automatisch finden' })).toBeEnabled()
  await expect(page.getByRole('heading', { name: 'Kamera', level: 2, exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Belichtung', level: 2 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Bildrate', level: 2 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Fernseher aus', level: 2 })).toBeVisible()
  // TV off: the threshold only while the switch is on
  const tvOff = page.getByRole('switch', { name: 'Lampen ausschalten, solange der Fernseher aus ist' })
  const threshold = page.getByRole('slider', { name: 'Fernseher gilt als aus bis Helligkeit' })
  await expect(tvOff).toBeChecked()
  await expect(threshold).toHaveValue('34')
  await tvOff.uncheck()
  await expect.poll(async () => (await params(page)).camautoonoff).toBe('0')
  await expect(threshold).toHaveCount(0)
  await tvOff.check()
  await expect.poll(async () => (await params(page)).camautoonoff).toBe('1')
  await expect(threshold).toBeVisible()
  const exposure = page.getByRole('slider', { name: 'Belichtung', exact: true })
  await expect(exposure).toHaveAttribute('min', '-12')
  await expect(exposure).toHaveAttribute('max', '12')
  await expect(page.getByRole('switch', { name: /^Belichtung und Weißabgleich festhalten/ })).toBeChecked()
  await expect(page.getByRole('slider', { name: 'Bilder pro Sekunde' })).toHaveAttribute('max', '30')
  // Which camera: back or front; the lens only on the back (the mock phone has a wide-angle lens)
  const which = page.locator('[data-card="which"]')
  await which.getByText('Weitwinkel', { exact: true }).click()
  await expect.poll(async () => (await params(page)).phonewidelens).toBe('1')
  // Zoom in tenths, shown as a factor, with − and + beside it
  const zoom = which.locator('.field[data-param="phonezoom"]')
  await expect(zoom).toContainText('1,0×')
  await expect(which.getByRole('button', { name: 'Weniger Zoom' })).toBeDisabled()
  await which.getByRole('button', { name: 'Mehr Zoom' }).click()
  await expect.poll(async () => (await params(page)).phonezoom).toBe('11')
  await expect(zoom).toContainText('1,1×')
  await which.getByRole('button', { name: 'Weniger Zoom' }).click()
  await expect.poll(async () => (await params(page)).phonezoom).toBe('10')
  await which.getByText('Vorderseite', { exact: true }).click()
  await expect.poll(async () => (await params(page)).phonefrontcamera).toBe('1')
  await expect(which.getByText('Weitwinkel', { exact: true })).toHaveCount(0)
  await which.getByText('Rückseite', { exact: true }).click()
  await expect.poll(async () => (await params(page)).phonefrontcamera).toBe('0')
  // Reset corners puts them a quarter in from each edge
  const corner = page.getByRole('button', { name: /^Ecke oben links/ })
  await corner.focus()
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await params(page)).camerapoint[0].x).toBe('30')
  await page.getByRole('button', { name: 'Ecken zurücksetzen' }).click()
  await expect.poll(async () => (await params(page)).camerapoint[0]).toEqual({ x: '25', y: '25' })
  await expect(corner).toHaveAccessibleName(/^Ecke oben links: 25 %, 25 %/)
  await expect(page.locator('.cam-split').getByRole('switch', { name: /^Ecken selbst neu suchen/ })).toBeVisible()
  await expect(page.getByText('Weißabgleich', { exact: true })).toHaveCount(0)
  await page.evaluate(() => localStorage.setItem('ambiback.next.advanced', '1'))
  await page.reload()
  await expect(page.getByRole('slider', { name: 'Farbsektoren je Seite' })).toBeVisible()
  await expect(page.getByText('Kamera im Detail')).toHaveCount(0)
  await expect(page.getByText('Experten-Optionen')).toHaveCount(0)

  // Device: start with the phone and the key; no firmware, wizard, restart, Wi-Fi or debug.
  await page.goto(URL(8097, 'device'))
  await page.getByRole('switch', { name: /^Licht nach dem Einschalten starten/ }).check()
  await expect.poll(async () => (await params(page)).phoneautostart).toBe('1')
  await page.getByRole('switch', { name: /^Beim Öffnen der App starten/ }).check()
  await expect.poll(async () => (await params(page)).phonestartonopen).toBe('1')
  await expect(page.getByRole('heading', { name: 'Fernsteuerung' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Dauerbetrieb' })).toBeVisible()
  await expect(page.getByText('App-Version')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Firmware' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Neu starten' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Einrichtung und Neustart' })).toHaveCount(0)
  await expect(page.getByText('Fehlersuche und WPS')).toHaveCount(0)
  await expect(page.getByText('Eigenes WLAN (Access Point) und Einrichtungsfenster')).toHaveCount(0)
  await expect(page.getByText('Parameter direkt setzen')).toBeVisible()

  // Live: battery, licence and TV instead of memory.
  await page.goto(URL(8097, 'live'))
  await expect(page.getByTestId('live-headline')).toContainText('Kamera liefert')
  await expect(page.getByRole('heading', { name: 'Akku', level: 3, exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Akku-Temperatur', level: 3 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Freier Arbeitsspeicher', level: 3 })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Empfangen', level: 3 })).toHaveCount(0)
  await expect(page.getByText(/kostenloser Modus, noch \d+ Minuten/)).toBeVisible()
  await expect(page.getByText(/\d+ %, lädt/)).toBeVisible()

  // The setup wizard and the pages a phone does not have lead to Light.
  for (const route of ['wizard', 'hue', 'setup']) {
    await page.goto(URL(8097, route))
    await expect(page).toHaveURL(route === 'setup' ? /#\/camera$/ : /#\/light$/)
  }
  // Nothing the UI asked of the phone was refused or missing.
  expect(failed).toEqual([])
})

test('a phone of app 0.9 shows its live state, history, load and colours like the app', async ({ page }) => {
  await page.goto(URL(8097, 'live'))
  await expect(page.getByTestId('live-headline')).toContainText('Kamera liefert')
  // The history fills five minutes at once, before many polls could
  await page.getByRole('radiogroup', { name: 'Zeitraum' }).locator('label', { hasText: '5 Min.' }).click()
  const fps = page.locator('[data-metric="phonefps"]')
  await expect(fps).toBeVisible()
  await expect.poll(async () => Number(await fps.getAttribute('data-points'))).toBeGreaterThan(250)
  for (const m of ['phonetvlevel', 'phonecpu', 'phonepps', 'batterytemp']) await expect(page.locator(`[data-metric="${m}"]`)).toBeVisible()
  // Firmware-only and replaced metrics are gone
  for (const m of ['camfps', 'wifirssi', 'freeheap']) await expect(page.locator(`[data-metric="${m}"]`)).toHaveCount(0)
  // Rows like the app: load of the app with its cores and the note
  const cpu = page.locator('[data-row="live.r.cpu"]')
  await expect(cpu).toContainText(/\d+ % \(8 Kerne\)/)
  await expect(cpu).toContainText('nicht die des ganzen Handys')
  await expect(page.locator('[data-row="live.r.tvlevel"]')).toContainText(/\d+ von 255/)
  await expect(page.locator('[data-row="live.r.frame"]')).toContainText('320 × 240')
  await expect(page.locator('[data-row="live.r.state"]')).toContainText('Läuft')
  await expect(page.locator('[data-row="live.r.corners"]')).toContainText('In Ordnung')
  // The colours it sends, and the colour of the picture over time
  await expect(page.getByTestId('sector-ring')).toHaveAttribute('data-count', '36')
  await expect.poll(async () => Number(await page.getByTestId('live-color-strip').getAttribute('data-count'))).toBeGreaterThan(250)
  await expect(page.getByTestId('phone-state-notice')).toHaveCount(0)
})

test('a phone without a picture and with moved corners says so, with a way to fix it', async ({ page }) => {
  await page.route('**/getstatusasjson*', async (route) => {
    const res = await route.fetch()
    const json = await res.json()
    await route.fulfill({ response: res, json: { ...json, phonestate: 'stalled', phonecorners: 'moved' } })
  })
  await page.goto(URL(8097, 'live'))
  await expect(page.getByTestId('live-headline')).toHaveText('Die Kamera liefert gerade kein Bild.')
  await expect(page.getByTestId('phone-state-notice')).toContainText('Die Kamera liefert kein Bild')
  const corners = page.getByTestId('phone-corners-notice')
  await expect(corners).toContainText('TV-Ecken passen nicht mehr')
  await corners.getByRole('link', { name: 'Ecken auf der Seite „Kamera“ setzen' }).click()
  await expect(page).toHaveURL(/#\/camera$/)
})

test('an older phone keeps its live view without the new parts', async ({ page }) => {
  await page.route('**/getstatusasjson*', async (route) => {
    const res = await route.fetch()
    const json = await res.json()
    for (const k of Object.keys(json)) if (/^phone/.test(k)) delete json[k]
    await route.fulfill({ response: res, json })
  })
  await page.route(/\/(getlivehistory|getsectorcolors)/, (route) => route.fulfill({ status: 404, body: 'Not found' }))
  await page.goto(URL(8097, 'live'))
  await expect(page.getByTestId('live-headline')).toContainText('Kamera liefert')
  await expect(page.locator('[data-metric="camfps"]')).toBeVisible()
  await expect(page.locator('[data-metric="phonefps"]')).toHaveCount(0)
  await expect(page.locator('.live-rows')).toHaveCount(0)
  await expect(page.getByTestId('sector-ring')).toHaveCount(0)
  await expect(page.getByTestId('live-color-strip')).toHaveCount(0)
  await expect(page.getByText(/\d+ %, lädt/)).toBeVisible()
})

test('a phone boosts its brightness up to 400 %', async ({ page }) => {
  await page.goto(URL(8097))
  const bright = page.getByRole('slider', { name: 'Helligkeit', exact: true })
  await expect(bright).toHaveCount(1)
  await expect(bright).toHaveAttribute('max', '400')
  await bright.focus()
  await page.keyboard.press('End')
  await expect.poll(async () => (await params(page)).phonebrightness).toBe('400')
  // brightness, the firmware value, stops at 100 %
  expect((await params(page)).brightness).toBe('255')
  await expect(page.getByText('Über 100 % werden dunkle Szenen heller')).toBeVisible()
  await page.keyboard.press('Home')
  await expect.poll(async () => (await params(page)).phonebrightness).toBe('10')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
})

test('a phone shows the boost above 100 % and every slider goes back to its default', async ({ page }) => {
  await page.goto(URL(8097))
  const bright = page.getByRole('slider', { name: 'Helligkeit', exact: true })
  const card = page.locator('[data-card="adjust"]')
  const shown = card.locator('[data-param="phonebrightness"] [data-testid="slider-value"]')
  const reset = page.getByRole('button', { name: 'Helligkeit auf Standard zurücksetzen (100 %)' })
  await bright.fill('100')
  await expect.poll(async () => (await params(page)).phonebrightness).toBe('100')
  await bright.blur()
  // At the default: no reset, no boost, a tick marks 100 %
  await expect(reset).toHaveCount(0)
  await expect(shown).toHaveText('100 %')
  await expect(bright).not.toHaveClass(/is-boost/)
  await expect(card.locator('[data-param="phonebrightness"] .range-tick')).toHaveCount(1)
  // Above 100 % the slider turns the warn colour and says "boosted", from 300 % the error colour
  await bright.fill('250')
  await expect.poll(async () => (await params(page)).phonebrightness).toBe('250')
  await bright.blur()
  await expect(shown).toHaveText('250 % · verstärkt')
  await expect(bright).toHaveClass(/is-boost(?!-)/)
  await expect(bright).not.toHaveClass(/is-boost-strong/)
  await expect(bright).toHaveAttribute('aria-valuetext', '250 % · verstärkt')
  await bright.fill('350')
  await expect.poll(async () => (await params(page)).phonebrightness).toBe('350')
  await bright.blur()
  await expect(bright).toHaveClass(/is-boost-strong/)
  await expect(shown).toHaveClass(/is-boost-strong/)
  // The reset sends the default like a normal change and then hides itself
  await expect(reset).toBeVisible()
  const box = await reset.boundingBox()
  expect(box.width).toBeGreaterThanOrEqual(44)
  expect(box.height).toBeGreaterThanOrEqual(44)
  await reset.click()
  await expect.poll(async () => (await params(page)).phonebrightness).toBe('100')
  await expect(reset).toHaveCount(0)
  await expect(shown).toHaveText('100 %')

  // Soft transitions (a list slider) get it from the parameter list: default 30
  const soft = page.getByRole('slider', { name: 'Weiche Übergänge' })
  const softReset = page.getByRole('button', { name: /^Weiche Übergänge auf Standard zurücksetzen/ })
  await soft.fill('60')
  await expect.poll(async () => (await params(page)).phonesmoothing).toBe('60')
  await soft.blur()
  await softReset.click()
  await expect.poll(async () => (await params(page)).phonesmoothing).toBe('30')
  await expect(softReset).toHaveCount(0)
})

test('a phone that reports it chooses the analysed picture edge, the TV shows it', async ({ page }) => {
  const presets = []
  page.on('request', (r) => {
    if (r.url().includes('/setpreset')) presets.push(new globalThis.URL(r.url()).search)
  })
  await page.goto(URL(8097))
  const card = page.locator('[data-card="adjust"]')
  const group = card.getByRole('radiogroup', { name: 'Genutzter Bildrand' })
  await expect(group.getByRole('radio')).toHaveCount(5)
  // The lamps link is not part of the brightness card; it sits under the mode
  await expect(card.getByRole('link', { name: 'Lampen verwalten' })).toHaveCount(0)
  await expect(page.getByTestId('lamps-link')).toBeVisible()
  await expect(page.getByTestId('tv-area')).not.toHaveClass(/is-flash/)
  await expect(group.getByRole('radio', { name: /^Normal/ })).toBeChecked()
  await expect(card.getByText('Wie weit ins Bild hinein die Farben genommen werden')).toBeVisible()
  await expect(group.getByRole('radio', { name: /^Normal/ })).toHaveAccessibleName(/20 %/)
  // The TV tints the band the colours come from (x: share of the width, y: of the height)
  const area = page.getByTestId('tv-area')
  await expect(area).toHaveAttribute('data-depth', '20,20')
  await group.locator('label', { hasText: 'Sehr breit' }).click()
  await expect.poll(async () => (await params(page)).caminnerpreset).toBe('5')
  await expect(area).toHaveAttribute('data-depth', '33,33')
  // The band stands out for a moment after a change, then goes back
  await expect(area).toHaveClass(/is-flash/)
  await expect(area).not.toHaveClass(/is-flash/, { timeout: 3000 })
  expect(presets).toContain('?param=setcaminnerpreset&value=5')
  await group.locator('label', { hasText: /^Schmal/ }).click()
  await expect.poll(async () => (await params(page)).caminnerpreset).toBe('2')
  await expect(area).toHaveAttribute('data-depth', '12,12')
  await group.locator('label', { hasText: /^Normal/ }).click()
  await expect.poll(async () => (await params(page)).caminnerpreset).toBe('3')

  // Separately: left and right wider (4:3 material); the shared choice then says custom
  await expect(card.getByTestId('area-custom')).toHaveCount(0)
  await card.getByText('Getrennt einstellen').click()
  await expect(card.getByText('4:3')).toBeVisible()
  const sides = card.getByRole('radiogroup', { name: 'Links und rechts' })
  const tops = card.getByRole('radiogroup', { name: 'Oben und unten' })
  await expect(sides.getByRole('radio', { name: /^Normal/ })).toBeChecked()
  await sides.locator('label', { hasText: 'Sehr breit' }).click()
  await expect.poll(async () => (await params(page)).phoneareavert).toBe('5')
  await expect.poll(async () => (await params(page)).caminnerpreset).toBe('999')
  expect((await params(page)).phoneareahori).toBe('3')
  await expect(area).toHaveAttribute('data-depth', '33,20')
  await expect(card.getByTestId('area-custom')).toBeVisible()
  await expect(group.getByRole('radio', { checked: true })).toHaveCount(0)
  await tops.locator('label', { hasText: /^Sehr schmal/ }).click()
  await expect.poll(async () => (await params(page)).phoneareahori).toBe('1')
  await expect(area).toHaveAttribute('data-depth', '33,8')
  // The shared level sets both sides again
  await group.locator('label', { hasText: /^Normal/ }).click()
  await expect.poll(async () => (await params(page)).caminnerpreset).toBe('3')
  await expect.poll(async () => [(await params(page)).phoneareahori, (await params(page)).phoneareavert]).toEqual(['3', '3'])
  await expect(area).toHaveAttribute('data-depth', '20,20')
  await expect(card.getByTestId('area-custom')).toHaveCount(0)
  await expect(sides.getByRole('radio', { name: /^Normal/ })).toBeChecked()
  // Not on the camera page of a phone: it belongs to the light
  await page.goto(URL(8097, 'camera'))
  await expect(page.getByRole('radiogroup', { name: 'Genutzter Bildrand' })).toHaveCount(0)
})

test('a phone without the picture edge shows neither the choice nor the band', async ({ page }) => {
  await page.route('**/getparamatersasjson*', async (route) => {
    const res = await route.fetch()
    const json = await res.json()
    delete json.caminnerpreset
    delete json.phoneareahori
    delete json.phoneareavert
    await route.fulfill({ response: res, json })
  })
  await page.goto(URL(8097))
  await expect(page.getByRole('slider', { name: 'Helligkeit', exact: true })).toBeVisible()
  await expect(page.getByRole('radiogroup', { name: 'Genutzter Bildrand' })).toHaveCount(0)
  await expect(page.getByTestId('tv-area')).toHaveCount(0)
})

test('the lamps of a phone can be switched, found, added and removed', async ({ page }) => {
  await page.goto(URL(8097, 'lamps'))
  await expect(page.getByRole('heading', { name: 'Lampen', level: 1 })).toBeVisible()
  const row = (name) => page.locator('.lamp', { hasText: name })
  await expect(row('Fake WLED')).toContainText('WLED · 10.0.2.2')
  await expect(row('Fake WLED')).toContainText('bekommt Licht')
  await expect(page.getByText(/stellst du in der App auf dem Handy ein/)).toBeVisible()

  await page.getByRole('switch', { name: 'Fake WLED ein oder aus' }).uncheck()
  await expect(row('Fake WLED')).toContainText('ausgeschaltet')
  expect((await lamps(page)).receivers.find((r) => r.id === 'wled:aabbcc000001').enabled).toBe('0')
  // One Hue area at a time: switching the second on switches the first off.
  await page.getByRole('switch', { name: 'Hue: Schlafzimmer ein oder aus' }).check()
  await expect(page.getByRole('switch', { name: 'Hue: Wohnzimmer TV ein oder aus' })).not.toBeChecked()

  // An AmbiBack device opens its own web page
  const web = page.getByRole('link', { name: 'Weboberfläche von LED Leiste öffnen' })
  await expect(web).toHaveAttribute('href', 'http://10.0.2.5/')
  await expect(web).toHaveAttribute('target', '_blank')
  await expect(row('Fake WLED').getByRole('link')).toHaveCount(0)

  // Adding in three cards like the app: AmbiBack devices, Philips Hue, more lamps
  await expect(page.getByRole('heading', { name: 'Lampen hinzufügen', level: 2 })).toBeVisible()
  const ambiback = page.locator('[data-add="ambiback"]')
  const hue = page.locator('[data-add="hue"]')
  const other = page.locator('[data-add="other"]')
  await expect(ambiback.getByRole('heading', { name: 'AmbiBack-Geräte' })).toBeVisible()
  await expect(ambiback.getByLabel('Art der Lampe')).toHaveCount(0)
  await expect(ambiback.getByLabel('IP-Adresse')).toBeVisible()
  await expect(hue.getByRole('heading', { name: 'Philips Hue' })).toBeVisible()
  await expect(hue.getByLabel('IP-Adresse')).toHaveCount(0)
  await expect(other.getByRole('heading', { name: 'Weitere Lampen' })).toBeVisible()

  await other.getByRole('button', { name: 'Lampen suchen' }).click()
  await expect(other.getByRole('button', { name: 'Suche läuft …' })).toBeDisabled()
  await expect(hue.getByRole('button', { name: 'Bridge suchen' })).toBeDisabled()
  await expect(other.getByRole('heading', { name: 'Gefunden' })).toBeVisible({ timeout: 8000 })
  // Each card shows what it found of its kinds
  await expect(hue.getByRole('button', { name: 'Hue Bridge Flur hinzufügen' })).toBeVisible()
  await expect(other.getByRole('button', { name: 'Hue Bridge Flur hinzufügen' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Fake Strip hinzufügen' }).click()
  await expect(other.getByText('Die Lampe ist hinzugefügt.')).toBeVisible({ timeout: 8000 })
  await expect(row('Fake Strip')).toContainText('LIFX')
  // A Hue bridge asks for its button first.
  await page.getByRole('button', { name: 'Hue Bridge Flur hinzufügen' }).click()
  await expect(hue.getByText(/Drücke jetzt den runden Knopf auf der Hue Bridge/)).toBeVisible()
  await expect(row('Hue: Flur')).toBeVisible({ timeout: 8000 })

  // By address: a wrong address is caught here, an address without a lamp by the phone.
  await other.getByLabel('Art der Lampe').selectOption('wled')
  await other.getByLabel('IP-Adresse').fill('wled.local')
  await other.getByLabel('IP-Adresse').press('Enter')
  await expect(other.getByText(/keine gültige IP-Adresse/)).toBeVisible()
  await other.getByLabel('IP-Adresse').fill('10.0.0.99')
  await other.getByLabel('IP-Adresse').press('Enter')
  await expect(other.getByText(/Unter dieser Adresse hat nichts geantwortet/)).toBeVisible({ timeout: 8000 })

  await page.getByRole('button', { name: 'Fake Strip entfernen' }).click()
  const dialog = page.getByRole('dialog', { name: 'Lampe entfernen?' })
  await expect(dialog).toContainText('Fake Strip')
  await dialog.getByRole('button', { name: 'Entfernen' }).click()
  await expect(row('Fake Strip')).toHaveCount(0)
  expect((await lamps(page)).receivers.map((r) => r.id)).not.toContain('lifx:d073d5000001')
})

test('the lamps of a Hue area on a phone get zones, brightness and colours', async ({ page }) => {
  const id = 'hue:001788fffe000001/area-1'
  const read = () => page.evaluate((i) => fetch(`/getlamps?id=${encodeURIComponent(i)}`).then((r) => r.json()), id)
  await page.goto(URL(8097, 'lamps'))
  const card = page.locator('details', { hasText: 'Hue-Lampen: Hue: Wohnzimmer TV' })
  await card.locator('summary').click()
  // The phone reads the names from the bridge first.
  const lamp = card.locator('.lampset-lamp', { hasText: 'Hue TV links' })
  await expect(lamp).toBeVisible({ timeout: 8000 })
  await expect(card.locator('.lampset-lamp')).toHaveCount(3)
  await expect(lamp).toContainText('Kein Feld gewählt')

  // Three fields on each side; the upper two on the left
  await lamp.getByRole('button', { name: 'Bereich 14 (Links)' }).click()
  await lamp.getByRole('button', { name: 'Bereich 15 (Links)' }).click()
  await expect(lamp.getByRole('button', { name: 'Bereich 14 (Links)' })).toHaveAttribute('aria-pressed', 'true')
  await expect(lamp).toContainText('mittlere Farbe der gewählten Felder')
  await expect.poll(async () => (await read()).lamps[0].zones).toBe(8192 + 16384)

  // Brightness in percent, sent as 0-255
  const brightness = lamp.getByRole('slider', { name: 'Helligkeit' })
  await brightness.focus()
  await page.keyboard.press('End')
  for (let i = 0; i < 50; i++) await page.keyboard.press('ArrowLeft')
  await expect.poll(async () => (await read()).lamps[0].brightness).toBe(128)

  // Delay of the whole area
  await card.getByRole('slider', { name: 'Verzögerung' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await read()).delay).toBe(10)

  // Own smoothing: switched on it starts at the one of all lamps (another test may
  // change that one meanwhile), off is -1
  const own = card.getByRole('switch', { name: /Eigene Glättung/ })
  await expect(own).not.toBeChecked()
  await own.check()
  await expect.poll(async () => (await read()).smoothing).toBeGreaterThanOrEqual(0)
  const start = (await read()).smoothing
  await card.getByRole('slider', { name: 'Glättung' }).focus()
  await page.keyboard.press('Home')
  await expect.poll(async () => (await read()).smoothing).toBe(0)
  await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await read()).smoothing).toBe(1)
  expect(start).toBeLessThanOrEqual(100)
  await own.uncheck()
  await expect.poll(async () => (await read()).smoothing).toBe(-1)
  await expect(card.getByRole('slider', { name: 'Glättung' })).toHaveCount(0)

  await lamp.getByRole('button', { name: 'Hue TV links blinken lassen' }).click()
  await expect(lamp.getByText('Die Lampe hat kurz geblinkt.')).toBeVisible()
})

test('the other lamps of a phone get brightness, colours and zones where they show one colour, AmbiBack devices colours', async ({ page }) => {
  const read = (i) => page.evaluate((x) => fetch(`/getlamps?id=${encodeURIComponent(x)}`).then((r) => r.json()), i)
  await page.goto(URL(8097, 'lamps'))
  // An AmbiBack device sets its brightness itself: colours, lowest brightness and delay only.
  const device = page.locator('details', { hasText: 'Farben und Verzögerung: LED Leiste' })
  await device.locator('summary').click()
  const deviceLamp = device.locator('.lampset-lamp')
  await expect(deviceLamp).toBeVisible()
  await expect(deviceLamp.getByRole('slider', { name: 'Helligkeit' })).toHaveCount(0)
  await expect(deviceLamp.getByRole('button', { name: 'Bereich 1 (Oben)' })).toHaveCount(0)
  await device.getByRole('slider', { name: 'Mindesthelligkeit' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await read('ambiback:246f28000089')).minbrightness).toBe(1)

  // A strip follows its layout: no fields.
  const strip = page.locator('details', { hasText: 'Helligkeit und Farben: Fake WLED' })
  await strip.locator('summary').click()
  const stripLamp = strip.locator('.lampset-lamp')
  await expect(stripLamp).toBeVisible()
  await expect(stripLamp.getByRole('button', { name: 'Bereich 14 (Links)' })).toHaveCount(0)
  await stripLamp.getByRole('slider', { name: 'Helligkeit' }).focus()
  await page.keyboard.press('Home')
  await expect.poll(async () => (await read('wled:aabbcc000001')).lamps[0].brightness).toBe(0)

  // A lamp with one colour takes it from the chosen fields.
  const bulb = page.locator('details', { hasText: 'Helligkeit und Farben: Stehlampe' })
  await bulb.locator('summary').click()
  const bulbLamp = bulb.locator('.lampset-lamp')
  await expect(bulbLamp).toContainText('Die Lampe zeigt die Farbe des ganzen Bildes')
  await bulbLamp.getByRole('button', { name: 'Bereich 1 (Oben)' }).click()
  await expect.poll(async () => (await read('lifx:d073d5000002')).lamps[0].zones).toBe(1)
  await bulbLamp.getByRole('button', { name: 'Stehlampe blinken lassen' }).click()
  await expect(bulbLamp.getByText('Die Lampe hat kurz geblinkt.')).toBeVisible()
})

test('a Govee lamp of a phone offers two light bars with a test light', async ({ page }) => {
  const writes = []
  page.on('request', (r) => {
    const u = new globalThis.URL(r.url())
    if (u.pathname === '/setreceiver') writes.push(Object.fromEntries(u.searchParams))
  })
  const govee = async () => (await lamps(page)).receivers.find((r) => r.id === 'govee:aabbccddeeff0011')
  await page.goto(URL(8097, 'lamps'))
  const card = page.locator('[data-setup="govee:aabbccddeeff0011"]')
  await card.locator('summary').click()
  await expect(card.getByRole('radio', { name: 'Zwei Leuchtbalken' })).toBeChecked()
  await expect(card.getByTestId('lamp-layout')).toHaveCount(0)
  await expect(card.getByRole('slider', { name: 'Segmente je Balken' })).toHaveValue('6')
  await card.getByRole('switch', { name: 'Linker Balken steht auf dem Kopf' }).click()
  await expect.poll(async () => (await govee()).bars.leftflip).toBe('1')
  await card.getByRole('button', { name: 'Testlicht zeigen' }).click()
  await expect.poll(() => writes.at(-1)).toEqual({ id: 'govee:aabbccddeeff0011', test: '1' })
  // Segments around the TV: the layout instead of the bars
  await card.getByRole('radio', { name: 'Farbe je Segment' }).check({ force: true })
  await expect.poll(async () => (await govee()).twobars).toBe('0')
  await expect(card.getByTestId('lamp-layout')).toBeVisible()
  await expect(card.getByTestId('lamp-bars')).toHaveCount(0)
  await card.getByRole('radio', { name: 'Zwei Leuchtbalken' }).check({ force: true })
  await expect.poll(async () => (await govee()).bars?.leftflip).toBe('1')
})

test('each lamp of a phone gets its layout, one colour and brightness through /setreceiver', async ({ page }) => {
  const writes = []
  page.on('request', (r) => {
    const u = new globalThis.URL(r.url())
    if (u.pathname === '/setreceiver') writes.push(Object.fromEntries(u.searchParams))
  })
  const lamp = async (id) => (await lamps(page)).receivers.find((r) => r.id === id)
  await page.goto(URL(8097, 'lamps'))
  await expect(page.getByText('Wie eine Lampe am Fernseher sitzt, stellst du unten je Lampe ein.', { exact: false })).toBeVisible()

  // WLED: LEDs per side, start corner and direction like the device's own LEDs
  const wled = page.locator('[data-setup="wled:aabbcc000001"]')
  await expect(wled.locator('summary')).toContainText('Anordnung: Fake WLED')
  await wled.locator('summary').click()
  await expect(wled.getByRole('switch', { name: 'Eine Farbe für die ganze Lampe' })).toHaveCount(0)
  const top = wled.getByRole('slider', { name: 'LEDs oben und unten (je)' })
  await expect(top).toHaveValue('32')
  await top.focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await lamp('wled:aabbcc000001')).layout.horizontal).toBe('33')
  expect(writes.at(-1)).toEqual({ id: 'wled:aabbcc000001', horizontal: '33' })
  // 2 × (33 + 18) = 102 set, the strip reports 100
  await expect(wled.getByTestId('lamp-count-differs')).toHaveText('Eingestellt: 102, die Lampe meldet 100.')
  await page.keyboard.press('ArrowLeft')
  await expect.poll(async () => (await lamp('wled:aabbcc000001')).layout.horizontal).toBe('32')
  await expect(wled.getByTestId('lamp-count-differs')).toHaveCount(0)
  // Start corner top left, then clockwise: direction 3, then 6
  await wled.getByRole('button', { name: 'Start in der Ecke oben links' }).click()
  await expect.poll(async () => (await lamp('wled:aabbcc000001')).layout.direction).toBe('3')
  await expect(wled.getByRole('button', { name: 'Start in der Ecke oben links' })).toHaveAttribute('aria-pressed', 'true')
  await wled.getByRole('radio', { name: 'im Uhrzeigersinn', exact: true }).check({ force: true })
  await expect.poll(async () => (await lamp('wled:aabbcc000001')).layout.direction).toBe('6')
  expect(writes.at(-1)).toEqual({ id: 'wled:aabbcc000001', direction: '6' })
  await wled.getByRole('button', { name: 'Start in der Ecke unten rechts' }).click()
  await wled.getByRole('radio', { name: 'gegen den Uhrzeigersinn', exact: true }).check({ force: true })
  await expect.poll(async () => (await lamp('wled:aabbcc000001')).layout.direction).toBe('1')

  // LIFX strip: one colour hides the layout, sections instead of LEDs
  const lifx = page.locator('[data-setup="lifx:d073d5000002"]')
  await lifx.locator('summary').click()
  const single = lifx.getByRole('switch', { name: 'Eine Farbe für die ganze Lampe' })
  await expect(single).toBeChecked()
  await expect(lifx.getByTestId('lamp-layout')).toHaveCount(0)
  await single.click()
  await expect(lifx.getByRole('slider', { name: 'Abschnitte oben und unten (je)' })).toHaveValue('6')
  await expect(lifx.getByTestId('lamp-count-differs')).toHaveText('Eingestellt: 18, die Lampe meldet 16.')
  expect((await lamp('lifx:d073d5000002')).single).toBe('0')
  await single.click()
  await expect(lifx.getByTestId('lamp-layout')).toHaveCount(0)
  await expect.poll(async () => (await lamp('lifx:d073d5000002')).single).toBe('1')

  // AmbiBack strip: LEDs and the device's brightness
  const device = page.locator('[data-setup="ambiback:246f28000089"]')
  await expect(device.locator('summary')).toContainText('Anordnung und Helligkeit: LED Leiste')
  await device.locator('summary').click()
  const bright = device.getByRole('slider', { name: 'Helligkeit' })
  await expect(bright).toHaveValue('180')
  await bright.focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await lamp('ambiback:246f28000089')).brightness).toBe('181')
  await page.keyboard.press('ArrowLeft')
  await expect.poll(async () => (await lamp('ambiback:246f28000089')).brightness).toBe('180')

  // A Hue area has nothing of this
  await expect(page.locator('[data-setup^="hue:"]')).toHaveCount(0)
})

test('a phone of an older app keeps the lamps without the setup', async ({ page }) => {
  await page.goto(URL(8098, 'lamps'))
  const dialog = page.getByRole('dialog', { name: 'Geräteschlüssel nötig' })
  await page.getByLabel('Geräteschlüssel', { exact: true }).fill('test1234')
  await dialog.getByRole('button', { name: 'Speichern und wiederholen' }).click()
  await expect(page.locator('.lamp', { hasText: 'Fake WLED' })).toBeVisible()
  await expect(page.locator('[data-setup]')).toHaveCount(0)
  await expect(page.getByText(/Anzahl der LEDs, Richtung/)).toBeVisible()
})

test('a phone with a device key asks for it once and sends it with every request', async ({ page }) => {
  const calls = []
  page.on('request', (r) => {
    const u = new globalThis.URL(r.url())
    if (/^\/(getreceivers|setreceiver|cam\.jpg|cam\.mjpeg|camdetect|setparam|setcolormode)/.test(u.pathname)) calls.push(u)
  })
  await page.goto(URL(8098, 'lamps'))
  const dialog = page.getByRole('dialog', { name: 'Geräteschlüssel nötig' })
  await expect(dialog).toContainText('mit einem Geräteschlüssel geschützt')
  // A wrong key is said to be wrong and is not stored.
  await page.getByLabel('Geräteschlüssel', { exact: true }).fill('falsch')
  await dialog.getByRole('button', { name: 'Speichern und wiederholen' }).click()
  await expect(dialog.getByRole('alert')).toHaveText(/Der Schlüssel stimmt nicht/)
  expect(await page.evaluate(() => localStorage.getItem('ambiback.claimKeys'))).toBeNull()
  // Closing the dialog leaves a message with a way back, and no dialog that keeps coming.
  await dialog.getByRole('button', { name: 'Abbrechen' }).click()
  await expect(page.getByText(/Ohne den Schlüssel kannst du die Lampen nicht sehen/)).toBeVisible()
  await page.waitForTimeout(6000)
  await expect(dialog).toHaveCount(0)
  await page.getByRole('button', { name: 'Schlüssel eingeben' }).click()
  await page.getByLabel('Geräteschlüssel', { exact: true }).fill('test1234')
  await dialog.getByRole('button', { name: 'Speichern und wiederholen' }).click()
  await expect(page.locator('.lamp', { hasText: 'Fake WLED' })).toBeVisible()
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('ambiback.claimKeys')))).toEqual({ 'http://127.0.0.1:8098': 'test1234' })

  // From now on every request carries the key: lamps, changes, the video, the detection.
  calls.length = 0
  await page.getByRole('switch', { name: 'Fake WLED ein oder aus' }).uncheck()
  await expect.poll(async () => (await lamps(page, 'test1234')).receivers[0].enabled).toBe('0')
  await page.goto(URL(8098, 'camera'))
  await expect(page.getByRole('img', { name: 'Kamerabild mit den Ecken des Fernsehers' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ecken automatisch finden' })).toBeEnabled()
  await page.locator('[data-card="which"]').getByText('Vorderseite', { exact: true }).click()
  await expect.poll(async () => (await params(page)).phonefrontcamera).toBe('1')
  await page.goto(URL(8098))
  await page.getByRole('group', { name: 'Modus' }).getByRole('button').nth(0).click()
  await expect.poll(async () => (await params(page)).ledmode).toBe('0')
  await expect(dialog).toHaveCount(0)
  const seen = new Set(calls.map((u) => u.pathname))
  for (const p of ['/setreceiver', '/cam.mjpeg', '/camdetect', '/setparam', '/setcolormode']) expect([...seen], p).toContain(p)
  for (const u of calls.filter((x) => x.port === '8098')) expect(u.searchParams.get('claimkey'), u.href).toBe('test1234')
})

test('a phone says when its free time stands still', async ({ page }) => {
  // The phone sends sessionpaused 1 while no lamp gets light (TV off, paused, cooling down)
  await page.route('**/getstatusasjson*', async (route) => {
    const json = await (await route.fetch()).json()
    await route.fulfill({ json: { ...json, tvon: '0', sessionpaused: '1' } })
  })
  await page.goto(URL(8097))
  await expect(page.getByTestId('session-left')).toContainText('Die Zeit steht, solange keine Lampe Licht bekommt')
})

test('a phone shows its camera live: on the TV of the light page and while the corners are set', async ({ page }) => {
  await page.goto(URL(8097))
  // The TV shows the picture between the corners, straightened; it changes five times a second.
  const tv = page.getByRole('img', { name: 'Das Fernsehbild, wie die Kamera es sieht' })
  await expect(tv).toBeVisible()
  await expect(tv).toHaveAttribute('style', /matrix3d/)
  const first = await tv.getAttribute('src')
  await expect.poll(() => tv.getAttribute('src')).not.toBe(first)
  // Light off: no video
  await page.getByRole('group', { name: 'Modus' }).getByRole('button').nth(0).click()
  await expect(tv).toHaveCount(0)
  await page.getByRole('group', { name: 'Modus' }).getByRole('button').nth(1).click()

  await page.goto(URL(8097, 'camera'))
  const picture = page.getByRole('img', { name: 'Kamerabild mit den Ecken des Fernsehers' })
  await expect(picture).toBeVisible()
  await expect(page.getByText('Live-Bild der Kamera')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Neues Bild' })).toHaveCount(0)
  const shown = await picture.getAttribute('src')
  await expect.poll(() => picture.getAttribute('src')).not.toBe(shown)
})

test('a phone without video still shows single pictures', async ({ page }) => {
  await page.route('**/getparamatersasjson*', async (route) => {
    const json = await (await route.fetch()).json()
    await route.fulfill({ json: { ...json, phonestream: '0' } })
  })
  const videos = []
  page.on('request', (r) => { if (r.url().includes('/cam.mjpeg')) videos.push(r.url()) })
  await page.goto(URL(8097, 'camera'))
  await expect(page.getByRole('img', { name: 'Kamerabild mit den Ecken des Fernsehers' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Neues Bild' })).toBeVisible()
  await page.goto(URL(8097))
  await expect(page.getByRole('img', { name: 'Das Fernsehbild, wie die Kamera es sieht' })).toHaveCount(0)
  expect(videos).toEqual([])
})

test('the panels of a Nanoleaf on a phone get zones, brightness and colours each', async ({ page }) => {
  const read = () => page.evaluate(() => fetch(`/getlamps?id=${encodeURIComponent('nanoleaf:s19abc')}`).then((r) => r.json()))
  await page.goto(URL(8097, 'lamps'))
  const card = page.locator('details', { hasText: 'Helligkeit und Farben: Nanoleaf Shapes' })
  await card.locator('summary').click()
  // Read from the lamp: one card per panel, named and found by blinking
  const panel = card.locator('.lampset-lamp[data-part="812"]')
  await expect(panel.getByRole('heading', { name: 'Panel 2' })).toBeVisible()
  await expect(card.locator('.lampset-lamp')).toHaveCount(3)
  await expect(card).toContainText('im Uhrzeigersinn von oben links')
  await expect(panel).toContainText('an seinem Platz in der Anordnung')
  await panel.getByRole('button', { name: 'Bereich 1 (Oben)' }).click()
  await expect.poll(async () => (await read()).lamps.find((l) => l.part === 812).zones).toBe(1)
  await panel.getByRole('slider', { name: 'Helligkeit' }).focus()
  await page.keyboard.press('Home')
  await expect.poll(async () => (await read()).lamps.find((l) => l.part === 812).brightness).toBe(0)
  // The other panels keep their settings
  expect((await read()).lamps.find((l) => l.part === 4011)).toMatchObject({ zones: 0, brightness: 255 })
  await panel.getByRole('button', { name: 'Panel 2 blinken lassen' }).click()
  await expect(panel.getByText('Die Lampe hat kurz geblinkt.')).toBeVisible()
})

test('a phone 0.2 gets colours, black level, film search and its own Hue area', async ({ page }) => {
  await page.goto(URL(8097))
  // Light: the colours card with the black level measured from a black picture
  const colours = page.locator('[data-param="phonecolors"]')
  await expect(colours.getByRole('heading', { name: 'Farben' })).toBeVisible()
  const warmth = colours.getByRole('slider', { name: 'Farbtemperatur' })
  await warmth.focus()
  await page.keyboard.press('ArrowLeft')
  await expect.poll(async () => (await params(page)).phonewarmth).toBe('-5')
  await colours.getByRole('button', { name: 'Schwarzwert jetzt messen' }).click()
  await expect(colours.getByText('Gemessen: Schwarzwert 14.')).toBeVisible()
  await expect.poll(async () => (await params(page)).phoneblacklevel).toBe('14')
  // A picture that stays too bright: the level it gave, the stored one stays
  await colours.getByRole('button', { name: 'Schwarzwert jetzt messen' }).click()
  await expect(colours.getByText('es ergab den Schwarzwert 97 (höchstens 128)')).toBeVisible()
  expect((await params(page)).phoneblacklevel).toBe('14')
  // Measured by the phone itself: its level instead of the slider
  const black = colours.getByRole('slider', { name: 'Schwarzwert', exact: true })
  await expect(black).toBeVisible()
  await colours.getByRole('switch', { name: /^Schwarzwert messen/ }).check()
  await expect.poll(async () => (await params(page)).phoneautoblack).toBe('1')
  await expect(black).toHaveCount(0)
  await expect(colours.getByTestId('black-measured')).toHaveText('Gemessener Schwarzwert: 14')
  await colours.getByRole('switch', { name: /^Schwarzwert messen/ }).uncheck()
  await expect.poll(async () => (await params(page)).phoneautoblack).toBe('0')
  // A high black level gets a notice
  await expect(colours.getByText(/Ein so hoher Schwarzwert/)).toHaveCount(0)
  await black.focus()
  await page.keyboard.press('End')
  await expect.poll(async () => (await params(page)).phoneblacklevel).toBe('128')
  await expect(colours.getByText(/Ein so hoher Schwarzwert/)).toBeVisible()
  // "Measure now" only while the light runs
  const modes = page.getByRole('group', { name: 'Modus' }).getByRole('button')
  await modes.nth(0).click()
  await expect(colours.getByRole('button', { name: 'Schwarzwert jetzt messen' })).toHaveCount(0)
  await modes.nth(1).click()
  await expect(colours.getByRole('button', { name: 'Schwarzwert jetzt messen' })).toBeVisible()
  // Reset colours, offered only while they are not neutral
  await colours.getByRole('button', { name: 'Farben zurücksetzen' }).click()
  await expect.poll(async () => {
    const p = await params(page)
    return [p.phonesaturation, p.phonewarmth, p.phoneblacklevel, p.phoneautoblack].join(' ')
  }).toBe('100 0 0 0')
  await expect(colours.getByRole('button', { name: 'Farben zurücksetzen' })).toHaveCount(0)

  // Camera: the question before the search; "off" explains instead of searching
  await page.goto(URL(8097, 'camera'))
  await expect(page.getByText('Was zeigt dein Fernseher gerade?')).toBeVisible()
  await page.getByText('Nichts, er ist aus').click()
  await expect(page.getByRole('button', { name: 'Ecken automatisch finden' })).toHaveCount(0)
  await page.getByText('Einen Film oder etwas, das sich bewegt').click()
  const started = page.waitForRequest((r) => r.url().includes('/camdetect?start=1'))
  await page.getByRole('button', { name: 'Ecken automatisch finden' }).click()
  expect((await started).url()).toContain('content=moving')
  await expect(page.getByText('Ecken gefunden.')).toBeVisible()

  // Lamps: the own area of the bridge, one lamp more, the last one stays
  await page.goto(URL(8097, 'lamps'))
  const own = page.locator('[data-hue-own]')
  await expect(own.getByRole('heading', { name: 'Eigener Hue-Bereich: AmbiBack 0XFF00507BDF1E' })).toBeVisible()
  // The switch follows the answer of the bridge, not the click
  const lamp = (name) => own.getByRole('switch', { name })
  await lamp(/Lightstrip/).click()
  await expect(lamp(/Lightstrip/)).toBeChecked()
  await lamp(/Hue Play links/).click()
  await expect(lamp(/Hue Play links/)).not.toBeChecked()
  await lamp(/Hue Play rechts/).click()
  await expect(lamp(/Hue Play rechts/)).not.toBeChecked()
  await lamp(/Lightstrip/).click()
  await expect(own.getByText('Ein Bereich braucht mindestens eine Lampe.')).toBeVisible()
  await expect(own.getByRole('switch', { name: /Lightstrip/ })).toBeChecked()
})

test('the licence of a phone can be read and its key entered', async ({ page }) => {
  await page.goto(URL(8097, 'device'))
  const card = page.locator('[data-phone-license]')
  await expect(card.getByRole('heading', { name: 'Vollversion' })).toBeVisible()
  await expect(card).toContainText('Die Testzeit ist vorbei')
  await expect(card.locator('code')).toHaveText('K7QM-2XRA-9TCE-WB4N')
  await expect(card.getByRole('link', { name: 'Lizenz kaufen' })).toHaveAttribute('href', /custom=K7QM-2XRA-9TCE-WB4N$/)
  const field = card.getByLabel('Lizenzschlüssel')
  await field.fill('nicht gültig')
  await card.getByRole('button', { name: 'Schlüssel prüfen' }).click()
  await expect(card.getByRole('status')).toContainText('kein gültiger Lizenzschlüssel')
  await field.fill('xx OTHER yy')
  await card.getByRole('button', { name: 'Schlüssel prüfen' }).click()
  await expect(card.getByRole('status')).toContainText('anderen Handy (Code ZZ9P-4LKW-QE2M-7HDA)')
  await field.fill('abc VALID def')
  await card.getByRole('button', { name: 'Schlüssel prüfen' }).click()
  await expect(card.getByRole('status')).toContainText('Vollversion für dieses Handy freigeschaltet')
  await expect(card).toContainText('Lizenz Nr. 17')
  await expect(card.getByLabel('Lizenzschlüssel')).toHaveCount(0)
  await expect(card.getByRole('link', { name: 'Lizenz kaufen' })).toHaveCount(0)
})

test('the device key of a phone can be set and removed from here', async ({ page }) => {
  await page.goto(URL(8097, 'device'))
  await expect(page.getByText(/Kein Schlüssel: Jeder im WLAN/)).toBeVisible()
  await page.getByRole('button', { name: 'Schlüssel setzen' }).click()
  const input = page.getByPlaceholder('Neuer Schlüssel')
  await input.fill('ab')
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect(page.getByText('Ein Schlüssel braucht 4 bis 32 Buchstaben oder Ziffern.')).toBeVisible()
  await input.fill('Geheim42')
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect(page.getByText('Gespeichert.')).toBeVisible()
  // The phone wants it now, and this browser has it
  await expect.poll(async () => (await params(page)).claimed).toBe('1')
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem('ambiback.claimKeys')))).toEqual({ 'http://127.0.0.1:8097': 'Geheim42' })
  expect((await lamps(page)).receivers).toBeUndefined()
  await expect(page.getByText(/mit einem Schlüssel geschützt/)).toBeVisible()
  // Removing it asks first; afterwards the phone is open again
  await page.getByRole('button', { name: 'Schlüssel ändern' }).click()
  await page.getByRole('button', { name: 'Schlüssel entfernen' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Schlüssel entfernen' }).click()
  await expect(page.getByText('Schlüssel entfernt.')).toBeVisible()
  await expect.poll(async () => (await params(page)).claimed).toBe('0')
  expect(await page.evaluate(() => localStorage.getItem('ambiback.claimKeys'))).toBe('{}')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
