import { describe, expect, it } from 'vitest'
import de from '../i18n/de.js'
import en from '../i18n/en.js'
import { makeT } from '../i18n/index.js'
import { ADD, brightnessPercent, brightnessValue, isIPv4, known, LAMP_KINDS, lampsBusy, MANUAL_KINDS, PHONE_ZONES, readLamps, readLampSettings, readSetup, SEARCH, toggleZone, zonesFromMask } from './lamps.js'

const answer = (search, add, message = '') => ({ receivers: [], search: { state: search, found: [] }, add: { state: add, message } })

describe('lamps of a phone', () => {
  it('asks every second only while a search or an add runs', () => {
    expect(lampsBusy(null)).toBe(false)
    expect(lampsBusy(answer(SEARCH.IDLE, ADD.IDLE))).toBe(false)
    expect(lampsBusy(answer(SEARCH.RUNNING, ADD.IDLE))).toBe(true)
    expect(lampsBusy(answer(SEARCH.DONE, ADD.IDLE))).toBe(false)
    expect(lampsBusy(answer(SEARCH.DONE, ADD.WORKING))).toBe(true)
    expect(lampsBusy(answer(SEARCH.DONE, ADD.BUTTON, 'button_hue'))).toBe(true)
    expect(lampsBusy(answer(SEARCH.DONE, ADD.ADDED))).toBe(false)
    expect(lampsBusy(answer(SEARCH.DONE, ADD.FAILED, 'not_found'))).toBe(false)
    // States may come as strings.
    expect(lampsBusy({ search: { state: '1' } })).toBe(true)
  })

  it('reads an answer whatever is missing', () => {
    expect(readLamps(null)).toEqual({ receivers: [], search: { state: 0, found: [] }, add: { state: 0, message: '' } })
    const full = { receivers: [{ id: 'wled:a', kind: 'wled' }, null], search: { state: 2, found: [{ key: 'lifx|b' }] }, add: { state: 3, message: 'no_area' } }
    expect(readLamps(full)).toEqual({ receivers: [{ id: 'wled:a', kind: 'wled' }], search: { state: 2, found: [{ key: 'lifx|b' }] }, add: { state: 3, message: 'no_area' } })
  })

  it('accepts only IPv4 addresses for a lamp added by hand', () => {
    for (const ok of ['10.0.2.2', ' 192.168.1.50 ', '255.255.255.255', '0.0.0.0']) expect(isIPv4(ok), ok).toBe(true)
    for (const bad of ['', '10.0.2', '10.0.2.256', 'wled.local', '10.0.2.2:80', 'http://10.0.2.2', '1.2.3.4.5']) expect(isIPv4(bad), bad).toBe(false)
  })

  it('has a text in both languages for every kind, state and message of the phone', () => {
    const keys = [
      ...LAMP_KINDS.map((k) => `lamps.kind.${k}`),
      ...['off', 'idle', 'sending', 'connecting', 'streaming', 'failed'].map((s) => `lamps.state.${s}`),
      ...['button_hue', 'button_nanoleaf', 'not_found', 'refused', 'no_button', 'no_area', 'failed'].map((m) => `lamps.msg.${m}`),
    ]
    for (const k of keys) {
      expect(de[k], k).toBeTruthy()
      expect(en[k], k).toBeTruthy()
    }
    expect(MANUAL_KINDS).toEqual(['ambiback', 'wled', 'govee', 'nanoleaf'])
  })

  it('shows an unknown kind or message as the phone sent it', () => {
    const t = makeT('de')
    expect(known(t, 'lamps.kind.wled', 'wled')).toBe('WLED')
    expect(known(t, 'lamps.kind.newthing', 'newthing')).toBe('newthing')
  })
})

describe('lamp settings of a Hue area', () => {
  it('reads the answer in a fixed shape', () => {
    expect(readLampSettings(null)).toEqual({ state: 0, zones: 16, panels: false, lampBrightness: 1, minBrightness: 0, minBrightnessMax: 50, delay: 0, delayMax: 1000, smoothing: null, smoothingMax: 100, lamps: [] })
    const d = readLampSettings({ state: '2', minbrightness: '10', delay: 300, lamps: [{ part: 1, name: 'Hue TV links', zones: 24576, red: 120 }, null] })
    expect(readLampSettings({ lampbrightness: 0 }).lampBrightness).toBe(0)
    expect(d.state).toBe(2)
    expect(d.minBrightness).toBe(10)
    expect(d.delay).toBe(300)
    expect(d.smoothing).toBe(null)
    expect(d.panels).toBe(false)
    expect(readLampSettings({ panels: 1 }).panels).toBe(true)
    expect(readLampSettings({ smoothing: -1 }).smoothing).toBe(-1)
    expect(readLampSettings({ smoothing: '40', smoothingmax: 100 })).toMatchObject({ smoothing: 40, smoothingMax: 100 })
    expect(d.lamps).toEqual([{ part: 1, name: 'Hue TV links', zones: 24576, brightness: 255, red: 120, green: 100, blue: 100 }])
  })

  it('has 16 zones, each once, numbered round the TV', () => {
    const all = Object.values(PHONE_ZONES).flat().sort((a, b) => a - b)
    expect(all).toEqual([...Array(16).keys()])
    expect(PHONE_ZONES.right).toEqual([5, 6, 7])
    expect(PHONE_ZONES.left).toEqual([13, 14, 15])
  })

  it('switches zones in the bit mask', () => {
    expect(toggleZone(0, 13)).toBe(8192)
    expect(toggleZone(toggleZone(0, 15), 15)).toBe(0)
    expect(toggleZone(0, 31)).toBe(2147483648)
    const z = zonesFromMask(24576)
    expect(z.length).toBe(16)
    expect(z.flatMap((on, i) => (on ? [i] : []))).toEqual([13, 14])
  })

  it('shows the brightness in percent', () => {
    expect(brightnessPercent(255)).toBe(100)
    expect(brightnessPercent(128)).toBe(50)
    expect(brightnessValue(100)).toBe(255)
    expect(brightnessValue(50)).toBe(128)
  })
})

describe('setup of a lamp', () => {
  const wled = { id: 'w', kind: 'wled', layout: { horizontal: '32', vertical: '18', direction: '1', minhorizontal: '1', maxhorizontal: '120', minvertical: '1', maxvertical: '60' }, count: '100', tunes: '1' }

  it('reads layout, count and brightness, LEDs or sections', () => {
    const s = readSetup(wled)
    expect(s).toMatchObject({ layout: { horizontal: 32, vertical: 18, direction: 1, minHorizontal: 1, maxHorizontal: 120, minVertical: 1, maxVertical: 60 }, single: null, brightness: null, count: 100, tunes: true, leds: true, any: true })
    expect(s.differs).toBe(null)
    expect(readSetup({ ...wled, count: '120' }).differs).toEqual({ set: 100, count: 120 })
    // Unknown count: no hint
    expect(readSetup({ ...wled, count: '0' }).differs).toBe(null)
    expect(readSetup({ ...wled, kind: 'govee' }).leds).toBe(false)
    expect(readSetup({ kind: 'ambiback', brightness: '180' })).toMatchObject({ brightness: 180, any: true, layout: null })
    // An AmbiBack strip has at least 8 LEDs per side
    expect(readSetup({ kind: 'ambiback', layout: { ...wled.layout, minhorizontal: '8', minvertical: '8' } }).layout).toMatchObject({ minHorizontal: 8, minVertical: 8 })
  })

  it('one colour hides the layout and its hint', () => {
    const s = readSetup({ kind: 'lifx', single: '1', count: '16' })
    expect(s).toMatchObject({ single: true, layout: null, differs: null, any: true })
    expect(readSetup({ ...wled, single: '1', count: '7' }).differs).toBe(null)
  })

  it('shows nothing new for an older app', () => {
    expect(readSetup({ id: 'x', kind: 'wled', enabled: '1' })).toMatchObject({ any: false, tunes: null, layout: null, single: null, brightness: null })
    expect(readSetup(null).any).toBe(false)
  })
})
