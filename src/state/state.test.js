import { describe, expect, it, vi } from 'vitest'
import { resolveLang, makeT } from '../i18n/index.js'
import { createThrottle } from '../lib/throttle.js'
import { routeFor, routeFromHash } from '../routes.js'
import { afterPoll, setLocal, valueOf, writeFinished, writeStarted } from './overrides.js'
import { deviceUiUrl, resolveStartDevice } from './storage.js'

describe('overrides', () => {
  const params = { brightness: '100' }

  it('keeps the local value until a poll that started after the write', () => {
    let o = writeStarted(setLocal({}, 'brightness', 200, 10), 'brightness')
    expect(valueOf(o, params, 'brightness')).toBe(200)
    o = afterPoll(o, 12) // write still running
    expect(valueOf(o, params, 'brightness')).toBe(200)
    o = writeFinished(o, 'brightness', 20, true)
    o = afterPoll(o, 15) // poll started before the write finished: old answer
    expect(valueOf(o, params, 'brightness')).toBe(200)
    o = afterPoll(o, 25)
    expect(valueOf(o, { brightness: '200' }, 'brightness')).toBe('200')
    expect(o).toEqual({})
  })

  it('drops the local value when the write failed', () => {
    let o = writeStarted(setLocal({}, 'brightness', 200, 10), 'brightness')
    o = writeFinished(o, 'brightness', 20, false)
    expect(valueOf(o, params, 'brightness')).toBe('100')
  })

  it('keeps a newer local change made after the write finished', () => {
    let o = writeStarted(setLocal({}, 'brightness', 200, 10), 'brightness')
    o = writeFinished(o, 'brightness', 20, true)
    o = setLocal(o, 'brightness', 210, 30)
    o = afterPoll(o, 25)
    expect(valueOf(o, params, 'brightness')).toBe(210)
  })
})

describe('throttle', () => {
  it('sends at most every 150 ms and the last value on flush', () => {
    vi.useFakeTimers()
    let now = 0
    const sent = []
    const th = createThrottle((v) => sent.push(v), 150, () => now)
    th.push(1)
    now = 50
    th.push(2)
    now = 100
    th.push(3)
    expect(sent).toEqual([1])
    now = 150
    vi.advanceTimersByTime(150)
    expect(sent).toEqual([1, 3])
    now = 160
    th.push(4)
    th.flush()
    expect(sent).toEqual([1, 3, 4])
    th.flush()
    expect(sent).toEqual([1, 3, 4])
    vi.useRealTimers()
  })
})

describe('routes', () => {
  it('maps old routes to the new pages', () => {
    expect(routeFromHash('#/ambient')).toBe('light')
    expect(routeFromHash('#/color')).toBe('light')
    expect(routeFromHash('#/camera')).toBe('camera')
    expect(routeFromHash('#/setup')).toBe('tv')
    expect(routeFromHash('#/system')).toBe('device')
    expect(routeFromHash('#/firmware')).toBe('device')
    expect(routeFromHash('#/hue')).toBe('hue')
    expect(routeFromHash('')).toBe('light')
    expect(routeFromHash('#/tv')).toBe('tv')
  })

  it('sends pages a device does not have to the one holding their settings', () => {
    const cam = { known: true, cameraPage: true, tvPage: false, hue: false }
    expect(routeFor('tv', cam)).toBe('camera')
    expect(routeFor('tv', { ...cam, tvPage: true })).toBe('tv')
    expect(routeFor('tv', { known: true, bridge: true, hue: true, tvPage: false, cameraPage: false })).toBe('hue')
    expect(routeFor('camera', { known: true, tvPage: true, cameraPage: false })).toBe('tv')
    expect(routeFor('camera', { known: false })).toBe('camera')
  })

  it('gives a phone its lamps page and neither setup wizard nor Hue page', () => {
    const phone = { known: true, phone: true, lamps: true, cameraPage: true, tvPage: false, hue: false }
    expect(routeFromHash('#/lamps')).toBe('lamps')
    expect(routeFor('lamps', phone)).toBe('lamps')
    expect(routeFor('lamps', { ...phone, lamps: false })).toBe('light')
    expect(routeFor('wizard', phone)).toBe('light')
    expect(routeFor('hue', phone)).toBe('light')
    expect(routeFor('tv', phone)).toBe('camera')
    for (const r of ['light', 'camera', 'live', 'device']) expect(routeFor(r, phone)).toBe(r)
    // Other devices: no lamps page, the wizard stays.
    const cam = { known: true, cameraPage: true, tvPage: true, hue: false }
    expect(routeFor('lamps', cam)).toBe('light')
    expect(routeFor('wizard', cam)).toBe('wizard')
  })

})

describe('start device', () => {
  it('prefers ?device=, then the stored address', () => {
    expect(resolveStartDevice({ search: '?device=10.0.0.5', stored: 'http://1.1.1.1', hostname: 'ambiback.github.io', protocol: 'https:' }))
      .toMatchObject({ base: 'http://10.0.0.5' })
    expect(resolveStartDevice({ stored: 'http://1.1.1.1', hostname: 'ambiback.github.io', protocol: 'https:' }))
      .toMatchObject({ base: 'http://1.1.1.1' })
  })

  it('uses the device that loaded the UI, even with a stored address', () => {
    expect(resolveStartDevice({ stored: 'http://1.1.1.1', hostname: '192.168.1.50', loadedByDevice: true })).toEqual({ base: '', sameOrigin: true })
  })

  it('uses the same origin when served by the device, not on GitHub Pages', () => {
    expect(resolveStartDevice({ hostname: '192.168.1.50', protocol: 'http:' })).toEqual({ base: '', sameOrigin: true })
    expect(resolveStartDevice({ hostname: 'ambiback.github.io', protocol: 'https:' })).toBeNull()
  })
})

describe('i18n', () => {
  it('follows the browser language unless chosen', () => {
    expect(resolveLang('auto', ['de-DE', 'en'])).toBe('de')
    expect(resolveLang('auto', ['fr-FR'])).toBe('en')
    expect(resolveLang('en', ['de-DE'])).toBe('en')
  })

  it('fills placeholders', () => {
    expect(makeT('de')('brightness.value', { value: 40 })).toBe('40 %')
  })
})

describe('switching from a device page', () => {
  const href = 'http://172.21.0.75/ui?device=172.21.0.80&lang=de#/light'
  it('goes to the other device\'s own /ui, same route, without ?device=', () => {
    expect(deviceUiUrl('172.21.0.80', { loadedByDevice: true, href })).toBe('http://172.21.0.80/ui?lang=de#/light')
    expect(deviceUiUrl('http://172.21.0.56', { loadedByDevice: true, href: 'http://172.21.0.75/ui#/tv' })).toBe('http://172.21.0.56/ui#/tv')
  })
  it('stays on the page on GitHub Pages, in the app, and for the same device', () => {
    expect(deviceUiUrl('172.21.0.80', { loadedByDevice: false, href })).toBeNull()
    expect(deviceUiUrl('172.21.0.80', { loadedByDevice: true, embedded: true, href })).toBeNull()
    expect(deviceUiUrl('172.21.0.75', { loadedByDevice: true, href })).toBeNull()
  })
})
