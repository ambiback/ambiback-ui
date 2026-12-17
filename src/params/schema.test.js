import { describe, expect, it } from 'vitest'
import firmware from '../../test/fixtures/firmware-params.json'
import de from '../i18n/de.js'
import en from '../i18n/en.js'
import { deriveCaps } from '../state/caps.js'
import { analysedArea, availableModes, PHONE_INNER_DEPTH, clampParam, decodeDirection, encodeDirection, MODE, paramDef, PARAMS, PRESET_GROUPS, readCorners, resolveParam, visibleParams } from './schema.js'

// The snapshot test/fixtures/firmware-params.json is the firmware's parameter
// list. The settings of a phone running the app "AmbiBack Cam" (phone*) are
// not firmware parameters and are the one exception to the two checks below;
// 'phone settings' further down checks them against the app's API instead.
const isPhoneParam = (p) => p.key.startsWith('phone')

describe('parameter list', () => {
  it('only uses parameter names the firmware reports', () => {
    const known = new Set(firmware.names)
    const unknown = PARAMS.filter((p) => !p.writeOnly && p.source !== 'status' && !isPhoneParam(p)).map((p) => p.key).filter((k) => !known.has(k))
    expect(unknown).toEqual([])
  })

  it('only writes with names the firmware accepts', () => {
    const writes = new Set(firmware.writes)
    expect(PARAMS.filter((p) => !isPhoneParam(p)).map((p) => p.write).filter((w) => !writes.has(w))).toEqual([])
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
    expect(adv.length).toBe(PARAMS.filter((p) => p.page === 'light' && !isPhoneParam(p)).length)
  })
})

// /getparamatersasjson of a phone running the app "AmbiBack Cam" (all values are strings).
const phoneParams = {
  devicetype: 'AmbiBack_Cam_Phone_Controller', deviceversion: '0.1', devicename: 'AmbiBack Cam Pixel', deviceid: '0XFF00507BDF1E', devicemac: '0200507BDF1E', deviceip: '10.0.2.16',
  brightnesspreset: '999', brightness: '255', ledmode: '3',
  camerapoint: { 0: { x: '25', y: '25' }, 1: { x: '75', y: '25' }, 2: { x: '25', y: '75' }, 3: { x: '75', y: '75' } },
  cammode: '2', camdetaillevel: '9', camresolution: '0', camautoonoff: '1',
  phone: '1', claimed: '0', phonereceivers: '1', phonesmoothing: '30', phoneexposure: '0', phoneexposuremin: '-12', phoneexposuremax: '12', phonemaxfps: '30', phonemaxfpsmin: '10', phonemaxfpsmax: '30',
  phonelockexposure: '1', phoneoffthreshold: '34', phonefrontcamera: '0', phoneautocorners: '0', phoneautostart: '0', finished: '0',
}

describe('phone (app AmbiBack Cam)', () => {
  it('is recognised by "phone": "1" and loses what only the firmware has', () => {
    const caps = deriveCaps(phoneParams)
    expect(caps).toMatchObject({
      known: true, phone: true, lamps: true, keyOnAll: false, camera: true, cameraPage: true,
      ambient: false, scenes: false, solidColor: false, led: false, ownLeds: false, relay: false, relayTarget: false, hue: false, dreamscreen: false, bridge: false, tvPage: false,
    })
    // Firmware parameters a phone might still report do not bring the features back.
    const noisy = deriveCaps({ ...phoneParams, ambientpreset: '0', vertical: '18', horizontal: '32', ambibackrelayto: 'AA', huebridgeip: '', dreamscreensupport: '0' })
    expect(noisy).toMatchObject({ ambient: false, scenes: false, led: false, ownLeds: false, relay: false, hue: false, dreamscreen: false, tvPage: false })
  })

  it('has lamps only when the app reports them, and wants the key everywhere only when it has one', () => {
    expect(deriveCaps({ ...phoneParams, phonereceivers: '0' }).lamps).toBe(false)
    // Lamp settings only from an app that has them, and only with its lamps
    expect(deriveCaps(phoneParams).lampSettings).toBe(false)
    expect(deriveCaps({ ...phoneParams, phonelamps: '1' }).lampSettings).toBe(true)
    expect(deriveCaps({ ...phoneParams, phonelamps: '1', phonereceivers: '0' }).lampSettings).toBe(false)
    expect(deriveCaps({ ...phoneParams, phonelamps: '1' }).allLampSettings).toBe(false)
    expect(deriveCaps({ ...phoneParams, phonelamps: '2' }).lampSettings).toBe(true)
    expect(deriveCaps({ ...phoneParams, phonelamps: '2' }).allLampSettings).toBe(true)
    expect(deriveCaps({ ...phoneParams, phonelamps: '2' }).ambibackSettings).toBe(false)
    expect(deriveCaps({ ...phoneParams, phonelamps: '3' }).allLampSettings).toBe(true)
    expect(deriveCaps({ ...phoneParams, phonelamps: '3' }).ambibackSettings).toBe(true)
    expect(deriveCaps({ ...phoneParams, claimed: '1' }).keyOnAll).toBe(true)
  })

  it('leaves other devices as they were', () => {
    for (const p of [camParams, ledParams, bridgeParams]) {
      expect(deriveCaps(p)).toMatchObject({ phone: false, lamps: false, keyOnAll: false })
      // A claimed firmware device keeps the key on protected parameters only.
      expect(deriveCaps({ ...p, claimed: '1' }).keyOnAll).toBe(false)
    }
    expect(deriveCaps(null)).toMatchObject({ phone: false, lamps: false, keyOnAll: false })
  })

  it('only pauses and resumes the light', () => {
    expect(availableModes(deriveCaps(phoneParams), false)).toEqual([MODE.OFF, MODE.CAMERA])
    expect(availableModes(deriveCaps(phoneParams), true)).toEqual([MODE.OFF, MODE.CAMERA])
  })

  it('shows the phone settings and, of the firmware parameters, only what the app accepts', () => {
    const caps = deriveCaps(phoneParams)
    const keys = (advanced) => visibleParams({ advanced, caps, params: phoneParams }).map((p) => p.key).sort()
    const phoneKeys = ['phoneautocorners', 'phoneautostart', 'phoneexposure', 'phonefrontcamera', 'phonelockexposure', 'phonemaxfps', 'phoneoffthreshold', 'phonesmoothing']
    expect(keys(false)).toEqual(['brightness', 'camautoonoff', 'devicename', ...phoneKeys].sort())
    expect(keys(true)).toEqual(['brightness', 'camautoonoff', 'camdetaillevel', 'devicename', ...phoneKeys].sort())
    // Also without the reported values nothing of the firmware's tuning is offered.
    const colourKeys = ['phoneareahori', 'phoneareavert', 'phoneautoblack', 'phoneblacklevel', 'phonebrightness', 'phonesaturation', 'phonestartonopen', 'phonewarmth', 'phonewidelens', 'phonezoom']
    const all = visibleParams({ advanced: true, caps, params: null }).map((p) => p.key).sort()
    // The analysed picture edge (caminnerpreset) is the firmware's key, which the phone reports from app 0.9 on
    expect(all).toEqual(['brightness', 'camautoonoff', 'camdetaillevel', 'caminnerpreset', 'devicename', ...phoneKeys, ...colourKeys].sort())
    // The colours of app 0.2 appear only when the phone reports them (0.1 does not)
    const v02 = { ...phoneParams, deviceversion: '0.2', phonesaturation: '100', phonewarmth: '0', phoneblacklevel: '0', phoneautoblack: '1' }
    expect(visibleParams({ page: 'light', section: 'phonecolors', advanced: false, caps, params: v02 }).map((p) => p.key))
      .toEqual(['phonesaturation', 'phonewarmth', 'phoneautoblack', 'phoneblacklevel'])
    // Lens and zoom only as the phone reports them, the zoom with the range of its camera
    const v03 = { ...phoneParams, phonezoom: '15', phonezoommin: '10', phonezoommax: '40' }
    const cam = visibleParams({ page: 'camera', advanced: false, caps, params: v03 }).map((p) => p.key)
    expect(cam).toContain('phonezoom')
    expect(cam).not.toContain('phonewidelens')
    expect(resolveParam(paramDef('phonezoom'), (k) => v03[k])).toMatchObject({ min: 10, max: 40 })
    expect(paramDef('phonezoom').format(15)).toMatch(/^1[.,]5×$/)
  })

  it('offers the picture edge only to a phone that reports it, with the depth of its level', () => {
    const caps = deriveCaps(phoneParams)
    expect(visibleParams({ advanced: false, caps, params: phoneParams }).map((p) => p.key)).not.toContain('caminnerpreset')
    expect(visibleParams({ advanced: false, caps, params: { ...phoneParams, caminnerpreset: '3' } }).map((p) => p.key)).toContain('caminnerpreset')
    expect(paramDef('caminnerpreset')).toMatchObject({ via: 'preset', write: 'setcaminnerpreset', phonePage: 'light' })
    expect(analysedArea(phoneParams, true)).toBeNull()
    // A share of the picture height; left and right as thick in pixels, so 9/16 of it in width
    expect(analysedArea({ ...phoneParams, caminnerpreset: '1' }, true)).toEqual({ x: 0.08 * 9 / 16, y: 0.08 })
    expect(analysedArea({ ...phoneParams, caminnerpreset: '3' }, true)).toEqual({ x: 0.2 * 9 / 16, y: 0.2 })
    expect(analysedArea({ ...phoneParams, caminnerpreset: '5' }, true)).toEqual({ x: 0.33 * 9 / 16, y: 0.33 })
    expect(Object.values(PHONE_INNER_DEPTH)).toEqual([0.08, 0.12, 0.2, 0.26, 0.33])
    // Separate levels (app 0.9): top/bottom and left/right, also when the shared one says custom
    expect(analysedArea({ caminnerpreset: '999', phoneareahori: '1', phoneareavert: '5' }, true)).toEqual({ x: 0.33 * 9 / 16, y: 0.08 })
    expect(analysedArea({ caminnerpreset: '3', phoneareahori: '4', phoneareavert: '4' }, true)).toEqual({ x: 0.26 * 9 / 16, y: 0.26 })
    expect(analysedArea({ caminnerpreset: '999' }, true)).toBeNull()
    expect(visibleParams({ page: 'light', section: 'phonearea', advanced: false, caps, params: { ...phoneParams, phoneareahori: '3', phoneareavert: '3' } }).map((p) => p.key))
      .toEqual(['phoneareahori', 'phoneareavert'])
    expect(analysedArea({ ...phoneParams, caminnerpreset: '999' }, true)).toBeNull()
    // The firmware reports the depths: caminnervert is the width of the side sectors
    expect(analysedArea({ caminnerhori: '0.150000', caminnervert: '0.200000' }, false)).toEqual({ x: 0.2, y: 0.15 })
    expect(analysedArea({ caminnerpreset: '3' }, false)).toBeNull()
  })

  it('marks the sliders that boost above 100 %', () => {
    expect(paramDef('phonebrightness').boost).toEqual({ from: 100, strong: 300 })
    expect(paramDef('colorvaluegain').boost).toEqual({ from: 100, strong: 300 })
  })

  it('places the phone settings: smoothing on Light, start on Device, the rest on Camera', () => {
    const page = (k) => paramDef(k).page
    expect(page('phonesmoothing')).toBe('light')
    expect(page('phoneautostart')).toBe('device')
    expect(page('phonestartonopen')).toBe('device')
    for (const k of ['phoneexposure', 'phonelockexposure', 'phoneoffthreshold', 'phonefrontcamera', 'phoneautocorners']) expect(page(k)).toBe('camera')
  })

  it('writes every phone setting with set<key> and hides it on firmware devices', () => {
    const phone = PARAMS.filter(isPhoneParam)
    expect(phone.length).toBe(18)
    for (const p of phone) {
      expect(p.write, p.key).toBe(`set${p.key}`)
      expect(p.via, p.key).toBeUndefined()
      expect(p.when(deriveCaps(phoneParams)), p.key).toBe(true)
      for (const fw of [camParams, ledParams, bridgeParams]) expect(p.when(deriveCaps(fw)), p.key).toBe(false)
    }
    expect(paramDef('phonesmoothing')).toMatchObject({ min: 0, max: 100 })
    expect(paramDef('phoneoffthreshold')).toMatchObject({ min: 5, max: 80 })
  })

  it('hides the exposure when the phone camera has no exposure correction', () => {
    const { phoneexposure, phoneexposuremin, phoneexposuremax, ...none } = phoneParams
    expect([phoneexposure, phoneexposuremin, phoneexposuremax]).toEqual(['0', '-12', '12'])
    expect(visibleParams({ advanced: true, caps: deriveCaps(none), params: none }).map((p) => p.key)).not.toContain('phoneexposure')
  })
})

describe('range from the device', () => {
  const def = paramDef('phoneexposure')
  const read = (params) => (key) => params[key]

  it('takes minimum and maximum from the parameters named by minKey and maxKey', () => {
    const d = resolveParam(def, read({ phoneexposuremin: '-6', phoneexposuremax: '9' }))
    expect(d).toMatchObject({ min: -6, max: 9, key: 'phoneexposure', write: 'setphoneexposure' })
    expect(clampParam(d, -20)).toBe(-6)
    expect(clampParam(d, 20)).toBe(9)
    expect(clampParam(d, 2.4)).toBe(2)
    expect(def).toMatchObject({ min: -12, max: 12 }) // the list entry itself is untouched
  })

  it('keeps the listed range when the device values are missing or unusable', () => {
    expect(resolveParam(def, read({}))).toBe(def)
    expect(resolveParam(def, read({ phoneexposuremin: '', phoneexposuremax: 'x' }))).toBe(def)
    expect(resolveParam(def, read({ phoneexposuremin: '4', phoneexposuremax: '4' }))).toBe(def)
    expect(resolveParam(def, read({ phoneexposuremin: '-3' }))).toMatchObject({ min: -3, max: 12 })
  })

  it('returns parameters with a fixed range as they are', () => {
    const fixed = paramDef('framelength')
    expect(resolveParam(fixed, () => '1')).toBe(fixed)
  })
})
