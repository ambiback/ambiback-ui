import { describe, expect, it } from 'vitest'
import firmware from '../../test/fixtures/firmware-params.json'
import de from '../i18n/de.js'
import en from '../i18n/en.js'
import { deriveCaps } from '../state/caps.js'
import { availableModes, clampParam, decodeDirection, encodeDirection, MODE, paramDef, PARAMS, PRESET_GROUPS, readCorners, visibleParams } from './schema.js'

describe('parameter list', () => {
  it('only uses parameter names the firmware reports', () => {
    const known = new Set(firmware.names)
    const unknown = PARAMS.filter((p) => !p.writeOnly && p.source !== 'status').map((p) => p.key).filter((k) => !known.has(k))
    expect(unknown).toEqual([])
  })

  it('only writes with names the firmware accepts', () => {
    const writes = new Set(firmware.writes)
    expect(PARAMS.map((p) => p.write).filter((w) => !writes.has(w))).toEqual([])
  })

  it('covers every camera value the firmware reports', () => {
    const keys = new Set(PARAMS.map((p) => p.key))
    expect(firmware.names.filter((n) => n.startsWith('cam') && !keys.has(n))).toEqual([])
  })

  it('has unique keys and complete entries', () => {
    const keys = PARAMS.map((p) => p.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const p of PARAMS) {
      expect(p.write, p.key).toMatch(/^set[a-z0-9]+$/)
      expect(['easy', 'advanced'], p.key).toContain(p.level)
      expect(['range', 'select', 'bool', 'text', 'number'], p.key).toContain(p.type)
      if (p.type === 'range') {
        expect(p.min, p.key).toBeLessThan(p.max)
        expect(p.def, p.key).toBeGreaterThanOrEqual(p.min)
        expect(p.def, p.key).toBeLessThanOrEqual(p.max)
      }
    }
  })

  it('has a label in both languages for every parameter', () => {
    for (const p of PARAMS) {
      expect(de[`param.${p.key}`], p.key).toBeTruthy()
      expect(en[`param.${p.key}`], p.key).toBeTruthy()
    }
  })

  it('keeps firmware limits that the old UI got wrong', () => {
    expect(paramDef('framesmoothing').max).toBe(8)
    expect(paramDef('framedelay').max).toBe(500)
  })

  it('preset groups point to existing parameters', () => {
    for (const [group, members] of Object.entries(PRESET_GROUPS)) {
      expect(paramDef(group).via).toBe('preset')
      for (const m of members) expect(paramDef(m).preset).toBe(group)
    }
  })

  it('clamps and snaps values', () => {
    const d = paramDef('framelength')
    expect(clampParam(d, 3)).toBe(10)
    expect(clampParam(d, 999)).toBe(100)
    expect(clampParam(d, 23)).toBe(25)
  })
})

describe('LED direction', () => {
  it('round-trips all eight start corner and direction pairs', () => {
    for (let d = 1; d <= 8; d++) {
      const { corner, cw } = decodeDirection(d)
      expect(encodeDirection(corner, cw)).toBe(d)
    }
    expect(decodeDirection(1)).toEqual({ corner: 'br', cw: false })
    expect(decodeDirection(6)).toEqual({ corner: 'tl', cw: true })
  })

  it('reads camera corners in firmware order TL, TR, BL, BR', () => {
    const c = readCorners({ camerapoint: { 0: { x: '10', y: '20' }, 1: { x: '90', y: '20' }, 2: { x: '10', y: '80' }, 3: { x: '90', y: '80' } } })
    expect(c).toEqual({ tl: { x: 10, y: 20 }, tr: { x: 90, y: 20 }, bl: { x: 10, y: 80 }, br: { x: 90, y: 80 } })
    expect(readCorners({})).toBeNull()
  })
})

describe('both languages', () => {
  it('have the same keys', () => {
    expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort())
  })
})

const camParams = Object.fromEntries(firmware.names.map((n) => [n, '0']))
camParams.devicetype = 'AmbiBack.Controller CAM'
camParams.ambibackrelayto = '' // the firmware sends '' when the device drives its LEDs
const ledParams = Object.fromEntries(firmware.names.filter((n) => !n.startsWith('cam')).map((n) => [n, '0']))
ledParams.devicetype = 'AmbiBack LED Controller'
ledParams.ambibackrelayto = ''
const bridgeParams = { ...ledParams, devicetype: 'AmbiBack Bridge Controller' }

describe('capabilities and modes', () => {
  it('offers Ambient on camera devices', () => {
    const caps = deriveCaps(camParams)
    expect(caps.camera).toBe(true)
    expect(caps.ambient).toBe(true)
    expect(caps.scenes).toBe(true)
    expect(availableModes(caps, false)).toEqual([MODE.OFF, MODE.CAMERA, MODE.AMBIENT, MODE.DEMO])
  })

  it('offers Video and Ambient on LED devices', () => {
    const caps = deriveCaps(ledParams)
    expect(caps.camera).toBe(false)
    expect(availableModes(caps, false)).toEqual([MODE.OFF, MODE.AMBIENT, MODE.VIDEO, MODE.DEMO])
  })

  it('offers Ambient scenes and solid colours on a bridge from firmware 0.5.233', () => {
    for (const deviceversion of ['0.5.233', '0.5.234', '0.6.0']) {
      const caps = deriveCaps({ ...bridgeParams, deviceversion })
      expect(caps.ambient).toBe(true)
      expect(caps.scenes).toBe(true)
      expect(caps.solidColor).toBe(true)
      expect(availableModes(caps, false)).toContain(MODE.AMBIENT)
    }
  })

  it('gives the bridge no TV page, other devices keep it', () => {
    expect(deriveCaps(camParams).tvPage).toBe(true)
    expect(deriveCaps(ledParams).tvPage).toBe(true)
    expect(deriveCaps(bridgeParams).tvPage).toBe(false)
    const noHue = { ...bridgeParams }
    delete noHue.huesupportenabled
    delete noHue.huebridgeip
    expect(deriveCaps(noHue).tvPage).toBe(true)
  })

  it('gives cameras a camera page and a TV page only while they drive LEDs', () => {
    const own = deriveCaps(camParams)
    expect(own.cameraPage).toBe(true)
    expect(own.ownLeds).toBe(true)
    expect(own.tvPage).toBe(true)
    const relaying = deriveCaps({ ...camParams, ambibackrelayto: 'CC50E39A038C' })
    expect(relaying.cameraPage).toBe(true)
    expect(relaying.relayTarget).toBe(true)
    expect(relaying.ownLeds).toBe(false)
    expect(relaying.tvPage).toBe(false)
    // A choice not yet confirmed by a poll counts.
    expect(deriveCaps({ ...camParams, ambibackrelayto: 'CC50E39A038C' }, '').tvPage).toBe(true)
    expect(deriveCaps(camParams, 'CC50E39A038C').tvPage).toBe(false)
    // LED devices and the bridge are not cameras.
    expect(deriveCaps(ledParams).cameraPage).toBe(false)
    expect(deriveCaps(bridgeParams).cameraPage).toBe(false)
  })

  it('hides the LED layout of a camera that sends its colours to another device', () => {
    const caps = deriveCaps({ ...camParams, ambibackrelayto: 'CC50E39A038C' })
    const keys = visibleParams({ advanced: true, caps, params: null }).map((p) => p.key)
    expect(keys).not.toContain('horizontal')
    expect(keys).not.toContain('sidetop')
    expect(keys).toContain('camvflip')
    expect(keys).toContain('ambibackrelayto')
  })

  it('offers only scenes on a bridge with firmware before 0.5.233', () => {
    const caps = deriveCaps({ ...bridgeParams, deviceversion: '0.5.232' })
    expect(caps.scenes).toBe(true)
    expect(caps.solidColor).toBe(false)
  })

  it('offers solid colours on a bridge whose version is unknown', () => {
    const noVersion = { ...bridgeParams }
    delete noVersion.deviceversion
    expect(deriveCaps(noVersion).solidColor).toBe(true)
    expect(deriveCaps({ ...bridgeParams, deviceversion: 'dev' }).solidColor).toBe(true)
  })

  it('offers solid colours on LED devices whatever the firmware', () => {
    expect(deriveCaps({ ...ledParams, deviceversion: '0.5.200' }).solidColor).toBe(true)
  })

  it('keeps Ambient hidden on a bridge without scene support', () => {
    const { ambientpreset, ...old } = bridgeParams
    expect(ambientpreset).toBeDefined()
    expect(deriveCaps(old).ambient).toBe(false)
  })

  it('shows Relay only in Advanced', () => {
    const caps = deriveCaps(camParams)
    expect(caps.relay).toBe(true)
    expect(availableModes(caps, true)).toContain(MODE.RELAY)
    expect(availableModes(caps, false)).not.toContain(MODE.RELAY)
  })

  it('shows Advanced parameters only in Advanced', () => {
    const caps = deriveCaps(camParams)
    const easy = visibleParams({ page: 'light', advanced: false, caps, params: camParams })
    const adv = visibleParams({ page: 'light', advanced: true, caps, params: camParams })
    expect(easy.every((p) => p.level === 'easy')).toBe(true)
    expect(adv.length).toBeGreaterThan(easy.length)
    expect(adv.length).toBe(PARAMS.filter((p) => p.page === 'light').length)
  })
})
