import { describe, expect, it } from 'vitest'
import { addSample, dropShare, duration, liveInterval, smoothed, fmt, headline, METRICS, niceMax, num, series, stats, yRange } from './live.js'
import de from '../i18n/de.js'
import en from '../i18n/en.js'

const metric = (key) => METRICS.find((m) => m.key === key)
const shown = (s, caps) => METRICS.filter((m) => m.show(s, caps)).map((m) => m.key)

const LED = { ledfps: '95', netfps: '20', netdrpfps: '4', wifirssi: '-57', freeheap: '162948', freepsram: '0', videostatus: 'connected' }
const CAM = { ledfps: '0', netfps: '0', netdrpfps: '0', camfps: '38', wifirssi: '-57', freeheap: '82432', freepsram: '3932924', camavrin: '38', camaecvalue: '434', camagcgain: '2' }
const BRIDGE = { ledfps: '131', netfps: '37', netdrpfps: '0', wifirssi: '-50', freeheap: '117624', freepsram: '0', hueenabled: '1', huefps: '36', dreamscreenstatus: 'disconnected', dreamscreenfps: '0' }

describe('live status', () => {
  it('reads numbers from the string fields', () => {
    expect(num(LED, 'ledfps')).toBe(95)
    expect(num(LED, 'freeheap', 1 / 1024)).toBeCloseTo(159.1, 1)
    expect(num(LED, 'missing')).toBeNull()
    expect(num({ x: 'abc' }, 'x')).toBeNull()
    expect(num(null, 'x')).toBeNull()
  })

  it('keeps only the window and marks failed polls', () => {
    let list = []
    list = addSample(list, 1000, LED, 2)
    list = addSample(list, 2000, null, 2)
    list = addSample(list, 3500, LED, 2)
    expect(list.map((x) => x.t)).toEqual([2000, 3500])
    expect(series(list, metric('ledfps')).map((p) => p.v)).toEqual([null, 95])
  })

  it('computes min, average and max over the values that exist', () => {
    expect(stats([{ v: 2 }, { v: null }, { v: 4 }, { v: 9 }])).toEqual({ min: 2, max: 9, avg: 5, n: 3 })
    expect(stats([{ v: null }])).toBeNull()
  })

  it('rounds the top of a chart to a readable number', () => {
    expect(niceMax(0)).toBe(10)
    expect(niceMax(38)).toBe(50)
    expect(niceMax(131)).toBe(200)
    expect(niceMax(22)).toBe(25)
    expect(niceMax(159)).toBe(200)
    expect(yRange(metric('ledfps'), { min: 90, max: 98 })).toEqual([0, 100])
    expect(yRange(metric('wifirssi'), { min: -57, max: -50 })).toEqual([-95, -30])
    expect(yRange(metric('wifirssi'), { min: -99, max: -20 })).toEqual([-100, -20])
  })

  it('formats whole numbers from 10 up, one decimal below', () => {
    expect(fmt(94.6)).toBe('95')
    expect(fmt(2.25)).toBe('2.3')
    expect(fmt(3)).toBe('3')
    expect(fmt(null)).toBe('–')
  })

  it('shows what each kind of device has', () => {
    expect(shown(LED, { led: true, ownLeds: true })).toEqual(['ledfps', 'netfps', 'netdrpfps', 'wifirssi', 'freeheap'])
    // A relaying camera drives no LEDs and receives nothing.
    expect(shown(CAM, { led: true, ownLeds: false, camera: true })).toEqual(['camfps', 'wifirssi', 'freeheap', 'freepsram', 'camavrin', 'camaecvalue', 'camagcgain'])
    expect(shown(CAM, { led: true, ownLeds: true, camera: true })).toContain('ledfps')
    // DreamScreen only while connected, Hue only while enabled.
    expect(shown(BRIDGE, { bridge: true })).toEqual(['ledfps', 'netfps', 'netdrpfps', 'huefps', 'wifirssi', 'freeheap'])
    expect(shown({ ...BRIDGE, hueenabled: '0' }, { bridge: true })).not.toContain('huefps')
  })

  it('sums up what the device is doing', () => {
    expect(headline(LED, { led: true, ownLeds: true })).toMatchObject({ key: 'live.head.video', tone: 'ok', vars: { fps: '20', led: '95' } })
    expect(headline(CAM, { camera: true })).toMatchObject({ key: 'live.head.camera', vars: { fps: '38' } })
    expect(headline(BRIDGE, { bridge: true })).toMatchObject({ key: 'live.head.bridge', vars: { fps: '37', led: '131', hue: '36' } })
    expect(headline({ ...LED, netfps: '0', ledfps: '0' }, { led: true, ownLeds: true }).key).toBe('live.head.idle')
    expect(headline(null, {}).key).toBe('live.head.offline')
  })

  it('averages the frame rates for the headline so one empty second does not flip it', () => {
    const list = [{ s: { ...BRIDGE, netfps: '38' } }, { s: { ...BRIDGE, netfps: '0' } }, { s: { ...BRIDGE, netfps: '38' } }, { s: { ...BRIDGE, netfps: '0' } }]
    expect(num(smoothed(list, 5), 'netfps')).toBe(19)
    expect(num(smoothed(list), 'netfps')).toBe(0)
    expect(headline(smoothed(list, 5), { bridge: true }).key).toBe('live.head.bridge')
    expect(smoothed([...list, { s: null }])).toBeNull()
  })

  it('asks every 5 s unless a stored choice says 2 or 10', () => {
    expect(liveInterval(null)).toBe(5)
    expect(liveInterval('2')).toBe(2)
    expect(liveInterval('10')).toBe(10)
    expect(liveInterval('1')).toBe(5)
  })

  it('gives the share of dropped frames', () => {
    expect(dropShare([{ s: LED }, { s: LED }, { s: null }])).toBeCloseTo(16.7, 1)
    expect(dropShare([{ s: CAM }])).toBeNull()
  })

  it('turns seconds into a readable duration', () => {
    expect(duration(42)).toEqual({ key: 'live.dur.s', vars: { s: 42 } })
    expect(duration(1265)).toEqual({ key: 'live.dur.m', vars: { m: 21 } })
    expect(duration(3725)).toEqual({ key: 'live.dur.h', vars: { h: 1, m: 2 } })
  })

  it('has a name in both languages for every metric', () => {
    for (const m of METRICS) {
      expect(de[`live.m.${m.key}`], m.key).toBeTruthy()
      expect(en[`live.m.${m.key}`], m.key).toBeTruthy()
    }
  })
})
