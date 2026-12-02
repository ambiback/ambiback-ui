import { describe, expect, it } from 'vitest'
import { compareVersions, firmwareOptions } from './firmware.js'
import { colorLights, parseHueLight, pairBridge } from './hue.js'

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
