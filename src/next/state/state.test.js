import { describe, expect, it, vi } from 'vitest'
import { resolveLang, makeT } from '../i18n/index.js'
import { createThrottle } from '../lib/throttle.js'
import { routeFromHash, oldUiHref } from '../routes.js'
import { afterPoll, setLocal, valueOf, writeFinished, writeStarted } from './overrides.js'
import { resolveStartDevice } from './storage.js'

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
    expect(routeFromHash('#/camera')).toBe('tv')
    expect(routeFromHash('#/setup')).toBe('tv')
    expect(routeFromHash('#/system')).toBe('device')
    expect(routeFromHash('#/firmware')).toBe('device')
    expect(routeFromHash('#/hue')).toBe('device')
    expect(routeFromHash('')).toBe('light')
    expect(routeFromHash('#/tv')).toBe('tv')
  })

  it('links to the current UI with the device', () => {
    expect(oldUiHref('http://10.0.0.5', { sameOrigin: false }, 'camera')).toBe('../?device=10.0.0.5#/camera')
    expect(oldUiHref('', { sameOrigin: true }, '')).toBe('../')
  })
})

describe('start device', () => {
  it('prefers ?device=, then the stored address', () => {
    expect(resolveStartDevice({ search: '?device=10.0.0.5', stored: 'http://1.1.1.1', hostname: 'ambiback.github.io', protocol: 'https:' }))
      .toMatchObject({ base: 'http://10.0.0.5' })
    expect(resolveStartDevice({ stored: 'http://1.1.1.1', hostname: 'ambiback.github.io', protocol: 'https:' }))
      .toMatchObject({ base: 'http://1.1.1.1' })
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
