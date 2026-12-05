import { describe, expect, it } from 'vitest'
import firmware from '../../test/fixtures/firmware-params.json'
import { makeT } from '../i18n/index.js'
import { deriveCaps } from '../state/caps.js'
import { buildIndex, search } from './search.js'

const params = Object.fromEntries(firmware.names.map((n) => [n, '0']))
params.devicetype = 'AmbiBack.Controller CAM'
const caps = deriveCaps(params)
const index = buildIndex({ t: makeT('de'), tOther: makeT('en'), caps, params })

describe('settings search on a phone', () => {
  const phoneParams = { devicetype: 'AmbiBack_Cam_Phone_Controller', devicename: 'Pixel', brightness: '255', brightnesspreset: '999', cammode: '2', camdetaillevel: '9', camresolution: '0', camautoonoff: '1', phone: '1', claimed: '0', phonereceivers: '1', phonesmoothing: '30', phoneexposure: '0', phoneexposuremin: '-12', phoneexposuremax: '12', phonelockexposure: '1', phoneoffthreshold: '34', phonefrontcamera: '0', phoneautocorners: '0', phoneautostart: '0' }
  const phoneCaps = deriveCaps(phoneParams)
  const phoneIndex = buildIndex({ t: makeT('de'), tOther: makeT('en'), caps: phoneCaps, params: phoneParams })
  const keys = phoneIndex.map((i) => i.key)

  it('finds the phone settings and the lamps on their pages', () => {
    expect(search(phoneIndex, 'belichtung').map((i) => i.key)).toEqual(expect.arrayContaining(['phoneexposure', 'phonelockexposure']))
    expect(search(phoneIndex, 'front camera')[0]).toMatchObject({ key: 'phonefrontcamera', page: 'camera' })
    expect(search(phoneIndex, 'setphonesmoothing')[0]).toMatchObject({ key: 'phonesmoothing', page: 'light' })
    expect(search(phoneIndex, 'lampen')[0]).toMatchObject({ key: 'lamps', page: 'lamps' })
  })

  it('offers nothing a phone cannot do', () => {
    for (const k of ['wizard', 'firmware', 'reboot', 'wps', 'hue', 'ambientcolor', 'ambientscenes', 'brightnesspreset', 'cammode', 'camresolution', 'colorpreset', 'debugserial']) expect(keys, k).not.toContain(k)
    expect(keys).toEqual(expect.arrayContaining(['brightness', 'camautoonoff', 'camdetaillevel', 'devicename', 'camerapoint', 'camdetect', 'claimkey', 'ledmode']))
  })

  it('keeps phone settings and lamps away from other devices', () => {
    const all = index.map((i) => i.key)
    expect(all.filter((k) => k.startsWith('phone') || k === 'lamps')).toEqual([])
    expect(all).toEqual(expect.arrayContaining(['wizard', 'firmware', 'reboot', 'wps']))
  })
})

describe('settings search', () => {
  it('finds every parameter of the list on a camera device', () => {
    const keys = new Set(index.map((i) => i.key))
    for (const n of firmware.names.filter((k) => k.startsWith('cam'))) expect(keys.has(n), n).toBe(true)
  })

  it('finds German and English words', () => {
    expect(search(index, 'weißabgleich').map((i) => i.key)).toContain('campreset')
    expect(search(index, 'white balance').map((i) => i.key)).toContain('campreset')
    expect(search(index, 'helligkeit')[0].page).toBe('light')
  })

  it('finds by firmware name and needs every word', () => {
    expect(search(index, 'setcamres').map((i) => i.key)).toEqual(['camresolution'])
    expect(search(index, 'kamera xyzzy')).toEqual([])
  })

  it('opens Hue on its own page', () => {
    expect(search(index, 'philips hue').find((i) => i.key === 'hue').page).toBe('hue')
  })

  it('sends TV settings of the bridge to the Hue and Device pages', () => {
    const bp = Object.fromEntries(firmware.names.filter((n) => !n.startsWith('cam')).map((n) => [n, '0']))
    bp.devicetype = 'AmbiBack Bridge Controller'
    const bi = buildIndex({ t: makeT('de'), tOther: makeT('en'), caps: deriveCaps(bp), params: bp })
    expect(bi.find((i) => i.key === 'horizontal').page).toBe('hue')
    expect(bi.find((i) => i.key === 'ambibackrelayto').page).toBe('device')
    expect(bi.some((i) => i.page === 'tv')).toBe(false)
  })

  it('sends camera settings to the camera page, LED layout only where the camera drives LEDs', () => {
    expect(index.find((i) => i.key === 'campreset').page).toBe('camera')
    expect(index.find((i) => i.key === 'camerapoint').page).toBe('camera')
    expect(index.find((i) => i.key === 'ambibackrelayto').page).toBe('camera')
    const relaying = { ...params, ambibackrelayto: 'CC50E39A038C' }
    const ri = buildIndex({ t: makeT('de'), tOther: makeT('en'), caps: deriveCaps(relaying), params: relaying })
    expect(ri.some((i) => i.key === 'horizontal')).toBe(false)
    expect(ri.some((i) => i.page === 'tv')).toBe(false)
    const own = { ...params, ambibackrelayto: '' }
    const oi = buildIndex({ t: makeT('de'), tOther: makeT('en'), caps: deriveCaps(own), params: own })
    expect(oi.find((i) => i.key === 'horizontal').page).toBe('tv')
  })

  it('marks Advanced settings', () => {
    const hit = search(index, 'Kontrast').find((i) => i.key === 'camcontrast')
    expect(hit.level).toBe('advanced')
  })
})
