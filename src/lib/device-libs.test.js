import { describe, expect, it } from 'vitest'
import { compareVersions, firmwareOptions } from './firmware.js'
import { blinkLight, colorLights, groupLights, pairBridge, parseHueLight, roomsFromGroups, zoneCoverage } from './hue.js'

describe('firmware versions', () => {
  it('compares major, minor and build numerically', () => {
    expect(compareVersions('0.5.231', '0.5.245')).toBe(-1)
    expect(compareVersions('0.10.0', '0.9.99')).toBe(1)
    expect(compareVersions('0.5.245', '0.5.245')).toBe(0)
  })

  it('offers downgrades and betas only in Advanced', () => {
    const index = { major: 0, minor: 5, build: 245, allowdowngrade: 1, downgradebuilds: [{ major: 0, minor: 5, build: 231 }], allowbeta: 1, betabuilds: [{ major: 0, minor: 6, build: 1 }] }
    expect(firmwareOptions(index, false)).toEqual([{ version: '0.5.245', kind: 'latest' }])
    expect(firmwareOptions(index, true).map((o) => o.kind)).toEqual(['latest', 'old', 'beta'])
  })
})

describe('hue', () => {
  it('parses the controller settings script', () => {
    const id = '00:17:88:01-0b'
    const text = `hueVars['${id}'].enabled = true;\nhueVars['${id}'].zones[0] = true;\nhueVars['${id}'].zones[7] = false;\nhueVars['${id}'].colbrightness = '200';\nhueVars['${id}'].colcorred = 90;`
    const s = parseHueLight(text, id)
    expect(s.enabled).toBe(true)
    expect(s.zones[0]).toBe(true)
    expect(s.zones[7]).toBe(false)
    expect(s.colbrightness).toBe(200)
    expect(s.colcorred).toBe(90)
    expect(s.colcorgreen).toBe(100)
  })

  it('keeps colour lights only', () => {
    const list = colorLights({
      1: { uniqueid: 'a', type: 'Extended color light' },
      2: { uniqueid: 'b', type: 'Dimmable light', productname: 'Hue white lamp' },
      3: { type: 'Extended color light' },
    })
    expect(list.map((l) => l.uniqueid)).toEqual(['a'])
    expect(list[0].key).toBe('1')
  })

  const zones = (...on) => Array.from({ length: 12 }, (_, i) => on.includes(i))
  const lights = [
    { key: '1', uniqueid: 'a', name: 'Sofa' },
    { key: '2', uniqueid: 'b', name: 'Lamp 10' },
    { key: '3', uniqueid: 'c', name: 'Lamp 2' },
    { key: '4', uniqueid: 'd', name: 'Balkon' },
  ]
  const settings = { a: { enabled: true, zones: zones(0, 5) }, b: { enabled: false, zones: zones(0) }, c: { enabled: true, zones: zones(0) } }

  it('reads rooms from the bridge groups', () => {
    const rooms = roomsFromGroups({ 1: { type: 'Entertainment', name: 'E', lights: ['1'] }, 2: { type: 'Room', name: 'Wohnzimmer', lights: [1, 2, 3] } })
    expect(rooms).toEqual([{ name: 'Wohnzimmer', lights: ['1', '2', '3'] }])
  })

  it('groups lights by room, used first, the rest in a last group', () => {
    const g = groupLights(lights, [{ name: 'Wohnzimmer', lights: ['1', '2', '3'] }], settings)
    expect(g.map((x) => x.name)).toEqual(['Wohnzimmer', ''])
    expect(g[0].used.map((l) => l.name)).toEqual(['Lamp 2', 'Sofa'])
    expect(g[0].unused.map((l) => l.name)).toEqual(['Lamp 10'])
    expect(g[1].unused.map((l) => l.name)).toEqual(['Balkon'])
  })

  it('filters lights by name and drops empty rooms', () => {
    const g = groupLights(lights, [{ name: 'Wohnzimmer', lights: ['1', '2', '3'] }], settings, 'balk')
    expect(g).toEqual([{ name: '', used: [], unused: [lights[3]] }])
  })

  it('counts the used lights per zone', () => {
    const c = zoneCoverage(lights, settings)
    expect(c[0].map((l) => l.name)).toEqual(['Sofa', 'Lamp 2'])
    expect(c[5].map((l) => l.name)).toEqual(['Sofa'])
    expect(c[1]).toEqual([])
  })

  it('lets a light blink through the bridge and reports bridge errors', async () => {
    let call
    await blinkLight('1.2.3.4', 'u', '7', async (url, opts) => {
      call = { url, opts }
      return { ok: true, json: async () => [{ success: {} }] }
    })
    expect(call.url).toBe('http://1.2.3.4/api/u/lights/7/state')
    expect(call.opts).toEqual({ method: 'PUT', body: '{"alert":"select"}' })
    await expect(blinkLight('1.2.3.4', 'u', '9', async () => ({ ok: true, json: async () => [{ error: { description: 'resource not available' } }] })))
      .rejects.toThrow('resource not available')
  })

  it('asks the bridge for a client key and explains a missing button press', async () => {
    let body
    const ok = await pairBridge('1.2.3.4', 'X#AmbiBack', async (url, opts) => {
      body = JSON.parse(opts.body)
      return { json: async () => [{ success: { username: 'u', clientkey: 'K' } }] }
    })
    expect(body).toEqual({ devicetype: 'X#AmbiBack', generateclientkey: true })
    expect(ok).toEqual({ username: 'u', clientkey: 'K' })
    await expect(pairBridge('1.2.3.4', 'X', async () => ({ json: async () => [{ error: { type: 101, description: 'link button not pressed' } }] })))
      .rejects.toMatchObject({ code: 'link' })
  })
})
