#!/usr/bin/env node
// Mock AmbiBack devices for development and tests. No real hardware needed.
//
//   node dev/mock-device.mjs            all profiles, ports 8088-8099
//   node dev/mock-device.mjs led 9000   one profile on one port
//
// Profiles: cam, led, bridge, claimed (device key "test-key"),
// old (firmware without /camdetect), slow (1.5 s per answer),
// camfail (corner detection fails), devbuild, phone (a phone running the app
// "AmbiBack Cam", with lamps), phonekey (the same with device key "test1234";
// MOCK_PHONE_KEY sets another key), govee (firmware that drives Govee lights;
// an API key with "BAD" in it is refused).
// A simulated Philips Hue bridge runs on port 8095 (pair with 127.0.0.1:8095).
// Every mock also serves ./dist, so http://127.0.0.1:8088/ is the UI talking
// to that mock from the same origin, and /ui is the loader page the firmware
// is asked to serve (it loads /device.js from the address in ?ui=, default
// this mock).
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PARAMS } from '../src/params/schema.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const { names } = JSON.parse(fs.readFileSync(path.join(root, 'test/fixtures/firmware-params.json'), 'utf8'))

const PROFILES = {
  cam: { port: 8088, type: 'AmbiBack.Controller CAM', name: 'Wohnzimmer TV', mode: '3' },
  led: { port: 8089, type: 'AmbiBack LED Controller', name: 'LED Leiste', mode: '2', noCam: true },
  bridge: { port: 8090, type: 'AmbiBack Bridge Controller', name: 'Bridge', mode: '4', noCam: true },
  claimed: { port: 8091, type: 'AmbiBack.Controller CAM', name: 'Gekoppelt', mode: '3', claimKey: 'test-key' },
  old: { port: 8092, type: 'AmbiBack.Controller CAM', name: 'Alte Firmware', mode: '3', version: '0.5.231', noCamdetect: true },
  slow: { port: 8093, type: 'AmbiBack.Controller CAM', name: 'Langsam', mode: '3', delay: 1500 },
  camfail: { port: 8094, type: 'AmbiBack.Controller CAM', name: 'Erkennung scheitert', mode: '3', detectFails: true },
  // A development build that is newer than the update server's latest release (0.5.245).
  devbuild: { port: 8096, type: 'AmbiBack.Controller CAM', name: 'Entwickler-Build', mode: '3', version: '0.5.250' },
  // A phone running the app "AmbiBack Cam": same API, fewer features, its own
  // settings and lamps. With a device key every call but parameters and status needs it.
  phone: { port: 8097, type: 'AmbiBack_Cam_Phone_Controller', name: 'AmbiBack Cam Pixel', mode: '3', phone: true },
  phonekey: { port: 8098, type: 'AmbiBack_Cam_Phone_Controller', name: 'Handy mit Schlüssel', mode: '3', phone: true, claimKey: process.env.MOCK_PHONE_KEY || 'test1234' },
  // Firmware that drives Govee lights itself
  govee: { port: 8099, type: 'AmbiBack LED Controller', name: 'Govee Leiste', mode: '1', noCam: true, govee: true },
}

// What the phone app reports (all values are strings) and what it accepts.
const PHONE_PARAMS = {
  deviceversion: '0.1', deviceid: '0XFF00507BDF1E', devicemac: '0200507BDF1E', deviceip: '10.0.2.16',
  brightnesspreset: '999', brightness: '255', cammode: '2', camdetaillevel: '9', camresolution: '0', camautoonoff: '1',
  phone: '1', claimed: '0', phonereceivers: '1', phonelamps: '3', phonestream: '1', phonesmoothing: '30', phoneexposure: '0', phoneexposuremin: '-12', phoneexposuremax: '12', phonemaxfps: '30', phonemaxfpsmin: '10', phonemaxfpsmax: '30',
  phonelockexposure: '1', phonetvexposure: '0', phoneoffthreshold: '34', phonefrontcamera: '0', phoneautocorners: '0', phoneautostart: '0',
  phonesaturation: '100', phonewarmth: '0', phoneblacklevel: '0', phoneautoblack: '0', phonestartonopen: '0',
  phonewidelens: '0', phonezoom: '10', phonezoommin: '10', phonezoommax: '80',
  phonebrightness: '100', phonebrightnessmin: '10', phonebrightnessmax: '400',
  // Analysed band at the screen edge, levels 1..5 like the firmware (app 0.9 and later)
  caminnerpreset: '3', phoneareahori: '3', phoneareavert: '3',
  phonelicense: '1', phonesetkey: '1',
}
const PHONE_RANGES = {
  brightness: [0, 255], camdetaillevel: [3, 15], camautoonoff: [0, 1], phonesmoothing: [0, 100], phonelockexposure: [0, 1], phonetvexposure: [0, 1],
  phoneoffthreshold: [5, 80], phonefrontcamera: [0, 1], phoneautocorners: [0, 1], phoneautostart: [0, 1],
  phonesaturation: [0, 200], phonewarmth: [-50, 50], phoneblacklevel: [0, 128], phoneautoblack: [0, 1], phonestartonopen: [0, 1], phonewidelens: [0, 1],
  caminnerpreset: [1, 5], phoneareahori: [1, 5], phoneareavert: [1, 5],
}
// Paths a phone with a device key answers only with the key.
const PHONE_KEYED = new Set(['/getlivehistory', '/getsectorcolors', '/setcolormode', '/setparam', '/setpreset', '/setcamerapoint', '/cam.jpg', '/cam.mjpeg', '/camdetect', '/discover', '/getreceivers', '/setreceiver', '/deletereceiver', '/searchreceivers', '/addreceiver', '/getlamps', '/setlamp', '/setlamps', '/blinklamp', '/blackmeasure', '/gethuelights', '/sethuelights', '/getlicense', '/setlicensekey', '/setdevicekey'])
// Firmware paths the phone does not have.
const PHONE_MISSING = /^\/(reboot|startwps|getfirmwareindex|autoupdate|updatestatus|getscannetworksasjson|refresh_|dreamscreenaddtonetwork|controllersettings_hue|setcolor$|firmware\/)/
const PHONE_FOUND = [
  { key: 'lifx|d073d5000001', kind: 'lifx', name: 'Fake Strip', ip: '10.0.2.2' },
  { key: 'hue|001788fffe000002', kind: 'hue', name: 'Hue Bridge Flur', ip: '10.0.2.3' },
  { key: 'nanoleaf|10.0.2.4', kind: 'nanoleaf', name: 'Nanoleaf Shapes', ip: '10.0.2.4' },
]
const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/

/**
 * The phone's own endpoints. Returns { json } | { text } | { status } for a
 * path the phone answers differently from the firmware, or null: then the
 * shared answers (parameters, picture, corners, detection) and the files follow.
 */
function createPhone(profile, P) {
  let black = { state: 0, polls: 0 }
  // Licence: a key with "VALID" unlocks, one with "OTHER" belongs to another phone
  const lic = { license: 'limited', keynumber: '' }
  const CODE = 'K7QM-2XRA-9TCE-WB4N'
  const licJson = () => ({
    license: lic.license, ...(lic.keynumber ? { keynumber: lic.keynumber } : {}), devicecode: CODE,
    ...(lic.license !== 'purchased' ? { shop: `https://www.checkout-ds24.com/product/785855?custom=${CODE}` } : {}),
  })
  const HUE_BRIDGE = 'hue:001788fffe000001'
  const hueLights = [
    { id: 'svc-1', name: 'Hue Play links', on: '1' },
    { id: 'svc-2', name: 'Hue Play rechts', on: '1' },
    { id: 'svc-3', name: 'Lightstrip', on: '0' },
  ]
  const receivers = [
    { id: 'wled:aabbcc000001', kind: 'wled', name: 'Fake WLED', ip: '10.0.2.2', enabled: '1', state: 'streaming' },
    { id: 'ambiback:246f28000089', kind: 'ambiback', name: 'LED Leiste', ip: '10.0.2.5', enabled: '1', state: 'sending' },
    { id: 'hue:001788fffe000001/area-1', kind: 'hue', name: 'Hue: Wohnzimmer TV', ip: '10.0.2.6', enabled: '1', state: 'streaming' },
    { id: 'hue:001788fffe000001/area-2', kind: 'hue', name: 'Hue: Schlafzimmer', ip: '10.0.2.6', enabled: '0', state: 'off' },
    { id: 'lifx:d073d5000002', kind: 'lifx', name: 'Stehlampe', ip: '10.0.2.7', enabled: '1', state: 'streaming' },
    { id: 'nanoleaf:s19abc', kind: 'nanoleaf', name: 'Nanoleaf Shapes', ip: '10.0.2.8', enabled: '1', state: 'streaming' },
    { id: 'govee:aabbccddeeff0011', kind: 'govee', name: 'Govee H6056', ip: '10.0.2.9', enabled: '1', state: 'streaming' },
  ]
  // How each lamp sits at the TV (newer apps; the phone with a key plays an older app without):
  // `layout` for lamps with parts that follow it, absent while `single` is "1".
  // A Govee lamp has `twobars`; while it is "1" (and `single` "0") `bars` instead of `layout`.
  const L = (h, v, d, min) => ({ horizontal: h, vertical: v, direction: d, minhorizontal: min, maxhorizontal: '120', minvertical: min, maxvertical: '60' })
  const setup = {
    'wled:aabbcc000001': { tunes: '1', count: '100', layout: L('32', '18', '1', '1') },
    'ambiback:246f28000089': { tunes: '1', brightness: '180', layout: L('30', '17', '8', '8') },
    'hue:001788fffe000001/area-1': { tunes: '1' },
    'hue:001788fffe000001/area-2': { tunes: '1' },
    'lifx:d073d5000002': { tunes: '1', count: '16', single: '1', saved: L('6', '3', '1', '1') },
    'nanoleaf:s19abc': { tunes: '1', count: '3', single: '0' },
    'govee:aabbccddeeff0011': { tunes: '1', count: '12', single: '0', twobars: '1', bars: { segments: '6', minsegments: '1', maxsegments: '30', barsswapped: '0', leftflip: '0', rightflip: '0' }, saved: L('3', '3', '1', '1') },
  }
  if (!profile.claimKey) for (const r of receivers) Object.assign(r, structuredClone(setup[r.id] || {}))
  for (const r of receivers) {
    // The layout a lamp keeps while it shows one colour
    Object.defineProperty(r, 'saved', { value: r.saved, writable: true, enumerable: false })
    // The bars a Govee lamp keeps while it shows segments or one colour
    if ('twobars' in r) Object.defineProperty(r, 'barsKept', { value: r.bars, writable: true, enumerable: false })
  }
  // Test lights of Govee bars asked for, by receiver id
  const tests = []
  /**
   * /setreceiver beyond `enabled`, like the app: `single` and `twobars` first,
   * then the layout or the bars within the lamp's own limits; `test=1` counts
   * a test light of the bars. A setting the lamp does not have or a
   * bad value changes nothing and answers an ERROR text; else null.
   */
  const setSetup = (r, q) => {
    const asked = ['horizontal', 'vertical', 'direction', 'brightness'].filter((k) => q(k) !== null)
    const next = { single: r.single, twobars: r.twobars, layout: r.layout, saved: r.saved, brightness: r.brightness, bars: r.bars }
    const bad = '/setreceiver: ERROR, invalid values'
    const num = (k) => (/^\d+$/.test(q(k)) ? Number(q(k)) : NaN)
    if (q('single') !== null) {
      if (!('single' in r) || !['0', '1'].includes(q('single'))) return bad
      next.single = q('single')
      if (next.single === '1' && next.layout) { next.saved = next.layout; next.layout = undefined }
      if (next.single === '0' && !next.layout && next.saved) next.layout = next.saved
    }
    if (q('twobars') !== null) {
      if (!('twobars' in r) || !['0', '1'].includes(q('twobars'))) return bad
      next.twobars = q('twobars')
    }
    if ('twobars' in r) {
      // Bars and layout follow the mode: bars alone while twobars is on, the layout while both are off
      const barsOn = next.twobars === '1' && next.single !== '1'
      if (barsOn && next.layout) { next.saved = next.layout; next.layout = undefined }
      if (!barsOn && next.single !== '1' && !next.layout && next.saved) next.layout = next.saved
      const keys = ['barsegments', 'barsswapped', 'leftflip', 'rightflip', 'test'].filter((k) => q(k) !== null)
      if (keys.length && !barsOn) return bad
      const b = { ...(next.bars || r.barsKept) }
      for (const k of keys) {
        const v = num(k)
        if (k === 'barsegments') { if (!(v >= 1 && v <= 30)) return bad; b.segments = String(v) }
        else if (k === 'test') { if (v !== 1) return bad; tests.push(r.id) }
        else { if (!(v === 0 || v === 1)) return bad; b[k] = String(v) }
      }
      next.bars = barsOn ? b : undefined
      if (next.bars) r.barsKept = next.bars
    }
    for (const k of asked) {
      const v = num(k)
      if (k === 'brightness') {
        if (!('brightness' in r) || !(v >= 5 && v <= 255)) return bad
        next.brightness = String(v)
        continue
      }
      const l = next.layout
      if (!l) return bad
      const [lo, hi] = k === 'direction' ? [1, 8] : [Number(l[`min${k}`]), Number(l[`max${k}`])]
      if (!(v >= lo && v <= hi)) return bad
      next.layout = { ...l, [k]: String(v) }
    }
    if ('single' in r) r.single = next.single
    if ('twobars' in r) {
      r.twobars = next.twobars
      if (next.bars) r.bars = next.bars; else delete r.bars
    }
    if ('brightness' in r) r.brightness = next.brightness
    r.saved = next.saved
    if (next.layout) r.layout = next.layout; else delete r.layout
    if (r.single === '1') SINGLE.add(r.id); else if ('single' in r) SINGLE.delete(r.id)
    delete areas[r.id]
    return null
  }
  // The lamps of each Hue area: read from the bridge on the first question (state 1, then 2),
  // the panels of the Nanoleaf likewise from the lamp, by panel id.
  // Another lamp is one lamp, part 0; zones count only for a lamp with one colour.
  const SINGLE = new Set(['lifx:d073d5000002'])
  const areas = {}
  const area = (id) => {
    if (!areas[id]) {
      const r = receivers.find((x) => x.id === id)
      const hue = r.kind === 'hue'
      const panels = r.kind === 'nanoleaf'
      const names = hue ? ['Hue TV links', 'Hue TV rechts', 'Hue Lightstrip'] : panels ? ['Panel 1', 'Panel 2', 'Panel 3'] : [r.name]
      const parts = panels ? [4011, 812, 2290] : names.map((n, i) => i)
      areas[id] = {
        state: hue || panels ? 1 : 2, kind: r.kind, panels: panels ? 1 : 0, minbrightness: 0, delay: 0, smoothing: -1,
        lamps: names.map((name, i) => ({ part: parts[i], name, zones: 0, brightness: 255, red: 100, green: 100, blue: 100 })),
      }
    }
    return areas[id]
  }
  const lampsOf = (id) => {
    const a = area(id)
    const zones = a.kind === 'hue' || a.panels || SINGLE.has(id) ? 16 : 0
    const json = { id, kind: a.kind, state: a.state, zones, panels: a.panels, lampbrightness: a.kind === 'ambiback' ? 0 : 1, minbrightness: a.minbrightness, minbrightnessmax: 50, delay: a.delay, delaymax: 1000, smoothing: a.smoothing, smoothingmax: 100, lamps: a.state === 2 ? a.lamps : [] }
    a.state = 2
    return { json }
  }
  const LAMP_RANGES = { zones: [0, 65535], brightness: [0, 255], red: [1, 200], green: [1, 200], blue: [1, 200] }
  let search = { state: 0, found: [], polls: 0 }
  let add = { state: 0, message: '', polls: 0, entry: null }
  const started = Date.now()
  const bridgeOf = (id) => id.split('/')[0]
  const setEnabled = (r, on) => {
    r.enabled = on ? '1' : '0'
    r.state = on ? (r.kind === 'ambiback' ? 'sending' : 'streaming') : 'off'
    // A Hue bridge streams to one area at a time.
    if (on && r.kind === 'hue') for (const o of receivers) if (o !== r && o.kind === 'hue' && bridgeOf(o.id) === bridgeOf(r.id)) setEnabled(o, false)
  }
  const lamp = (id, e, name = e.name) => ({ id, kind: e.kind, name, ip: e.ip, enabled: '0', state: 'off' })
  // A running search or add moves on with every read: state 1 (or 4) -> 2 (or 3).
  const step = () => {
    if (search.state === 1 && ++search.polls >= 2) {
      const have = new Set(receivers.map((r) => r.id.split(/[:/]/)[1]))
      search = { state: 2, found: PHONE_FOUND.filter((f) => !have.has(f.key.split('|')[1])), polls: 0 }
    }
    if ((add.state === 1 || add.state === 4) && ++add.polls >= 2) {
      const e = add.entry
      if (!e) add = { state: 3, message: 'not_found', polls: 0, entry: null }
      else {
        const id = `${e.kind}:${(e.key || e.ip).split('|').pop()}`
        const added = e.kind === 'hue' ? [lamp(`${id}/area-1`, e, 'Hue: Flur'), lamp(`${id}/area-2`, e, 'Hue: Küche')] : [lamp(id, e)]
        receivers.push(...added)
        setEnabled(added[0], true)
        search.found = search.found.filter((f) => f.key !== e.key)
        add = { state: 2, message: '', polls: 0, entry: null }
      }
    }
  }
  const list = () => ({ json: { receivers, search: { state: search.state, found: search.found }, add: { state: add.state, message: add.message } } })
  const status = () => {
    const off = P.ledmode === '0'
    const fps = off ? '0' : String(Math.round(26 + wave(30, 2)))
    const s = {
      devicename: P.devicename, deviceip: P.deviceip, videostatus: 'disconnected', modestatus: off ? 'Off' : 'Cam', wifinetwork: '', wifirssi: '-30',
      ledfps: fps, uptime: String(Math.round((Date.now() - started) / 1000)), camfps: fps,
      battery: String(Math.round(82 + wave(120, 3))), charging: '1', batterytemp: String(Math.round(31 + wave(90, 2))), tvon: '1', cooling: '0',
      license: lic.license, sessionleft: String(Math.max(0, 1800 - Math.round((Date.now() - started) / 1000) % 1800)), sessionpaused: '0',
      receivers: String(receivers.length), receiverson: String(receivers.filter((r) => r.enabled === '1').length),
    }
    // Live state of app 0.9: what its Live page shows
    const live = sample(0)
    Object.assign(s, {
      phonestate: off ? 'off' : 'on', phonefps: off ? '0.0' : live.fps.toFixed(1), phoneframe: '320x240', phonetvlevel: String(live.tv),
      phonecpu: String(live.cpu), phonecores: '8', phonepackets: String(off ? 0 : Math.round((Date.now() - started) / 1000 * 25)),
      phonesectors: String(4 * Number(P.camdetaillevel || 9)), phonecorners: 'ok', phoneblack: P.phoneblacklevel || '0', batterytemp: live.temp.toFixed(1),
    })
    s.finished = '0'
    return s
  }
  // One second of live values, `ago` seconds back
  const sample = (ago) => {
    const at = Date.now() / 1000 - ago
    const w = (period, amp) => Math.sin((at / period) * Math.PI * 2) * amp
    return {
      fps: Math.round((29.3 + w(30, 0.6)) * 10) / 10, tv: Math.round(170 + w(45, 45)), cpu: Math.round(14 + w(25, 4)),
      pps: Math.round((25 + w(20, 0.8)) * 10) / 10, temp: Math.round((31 + w(90, 2)) * 10) / 10,
      // The colour of the whole picture: a film slowly going from blue to warm
      color: [Math.round(90 + w(60, 70)), Math.round(110 + w(80, 40)), Math.round(150 - w(60, 80))].map((v) => v.toString(16).padStart(2, '0')).join(''),
    }
  }
  const history = () => {
    const samples = []
    if (P.ledmode === '0') return { interval: 1, now: 0, samples: [] }
    for (let t = -299; t <= 0; t++) samples.push({ t, ...sample(-t) })
    return { interval: 1, now: Date.now(), samples }
  }
  const sectorColors = () => {
    if (P.ledmode === '0') return { colors: [], layout: { top: 0, right: 0, bottom: 0, left: 0, corners: 0 } }
    const n = Number(P.camdetaillevel || 9)
    const turn = Date.now() / 1000 / 20
    const colors = []
    for (let i = 0; i < 4 * n; i++) {
      const h = ((i / (4 * n) + turn) % 1) * 360
      const f = (k) => { const x = (k + h / 60) % 6; return Math.round(255 * (1 - 0.75 * Math.max(0, Math.min(x, 4 - x, 1)))) }
      colors.push([f(5), f(3), f(1)].map((v) => v.toString(16).padStart(2, '0')).join(''))
    }
    return { colors, layout: { top: n, right: n, bottom: n, left: n, corners: 0 } }
  }
  return (u) => {
    const q = (k) => u.searchParams.get(k)
    const keyOk = !profile.claimKey || q('claimkey') === profile.claimKey
    if (u.pathname === '/checkkey') return keyOk ? { json: { success: '1' } } : { status: 403 }
    if (PHONE_KEYED.has(u.pathname) && !keyOk) return { status: 403 }
    if (PHONE_MISSING.test(u.pathname)) return { status: 404 }
    switch (u.pathname) {
      case '/getstatusasjson': return { json: status() }
      case '/getlivehistory': return { json: history() }
      case '/getsectorcolors': return { json: sectorColors() }
      case '/discover': return { json: [] }
      case '/setpreset': {
        // The levels the phone has, like the firmware; other presets are accepted and ignored
        const key = (q('param') || '').replace(/^set/, '')
        if (key !== 'caminnerpreset' || !(key in P)) return { text: '/setpreset: OK' }
        const n = Number(q('value'))
        const r = PHONE_RANGES[key]
        if (!Number.isInteger(n) || n < r[0] || n > r[1]) return { text: `console.log("ERROR, invalid value for set${key}");` }
        P[key] = String(n)
        // The shared level sets both sides
        if ('phoneareahori' in P) P.phoneareahori = P.phoneareavert = String(n)
        return { text: `// Changed ${key} to ${n}` }
      }
      case '/setcolormode': {
        const m = q('mode')
        if (m !== '0' && m !== '3') return { text: '/setcolormode: ERROR, invalid MODE.' }
        P.ledmode = m
        return { text: `/setcolormode: Switched to MODE${m}` }
      }
      case '/setparam': {
        const key = (q('param') || '').replace(/^set/, '')
        const v = q('value')
        if (key === 'devicename' && v) {
          P.devicename = v
          return { text: `/setparam: Successfully set new value ${v}` }
        }
        const r = (key === 'phoneexposure' || key === 'phonemaxfps' || key === 'phonezoom' || key === 'phonebrightness') && key in P ? [Number(P[key + 'min']), Number(P[key + 'max'])] : PHONE_RANGES[key]
        if (!r) return { text: `/setparam: ERROR, unknown parameter ${q('param')}` }
        const n = Number(v)
        if (v === null || v === '' || !Number.isInteger(n) || n < r[0] || n > r[1]) return { text: '/setparam: ERROR, invalid value' }
        P[key] = String(n)
        // A side of the picture edge: the shared level when both are equal, else custom (999)
        if ((key === 'phoneareahori' || key === 'phoneareavert') && 'caminnerpreset' in P) {
          P.caminnerpreset = P.phoneareahori === P.phoneareavert ? P.phoneareahori : '999'
        }
        // Like the app: brightness (0..255) is phonebrightness up to 100 %
        if (key === 'phonebrightness' && 'brightness' in P) P.brightness = String(Math.round(Math.min(n, 100) * 255 / 100))
        if (key === 'brightness' && 'phonebrightness' in P) P.phonebrightness = String(Math.max(10, Math.round(n * 100 / 255)))
        return { text: `/setparam: Successfully set new value ${v}` }
      }
      case '/getreceivers':
        step()
        return list()
      case '/getlicense': return { json: licJson() }
      case '/setlicensekey': {
        const k = q('key') || ''
        if (!k.trim()) return { text: '/setlicensekey: ERROR, invalid values' }
        if (/VALID/i.test(k)) {
          lic.license = 'purchased'
          lic.keynumber = '17'
          return { json: { result: 'valid', ...licJson() } }
        }
        if (/OTHER/i.test(k)) return { json: { result: 'otherdevice', keydevice: 'ZZ9P-4LKW-QE2M-7HDA', ...licJson() } }
        return { json: { result: 'notakey', ...licJson() } }
      }
      case '/setdevicekey': {
        const k = (q('newkey') || '').trim()
        if (q('newkey') === null || (k && !/^[A-Za-z0-9]{4,32}$/.test(k))) return { text: '/setdevicekey: ERROR, invalid key' }
        profile.claimKey = k
        P.claimed = k ? '1' : '0'
        return { json: { success: '1', claimed: P.claimed, message: 'Device key set' } }
      }
      case '/blackmeasure':
        // Two answers "running", then the black level of a black picture; every
        // second measurement stays too bright and answers the level it gave
        if (q('start') !== null) black = { state: 1, polls: 0, runs: (black.runs || 0) + 1 }
        else if (black.state === 1 && ++black.polls >= 2) {
          if (black.runs % 2 === 0) {
            black = { ...black, state: 3, polls: 0 }
            return { json: { state: 3, level: 97 } }
          }
          black = { ...black, state: 2, polls: 0 }
          P.phoneblacklevel = '14'
          P.phoneautoblack = '0'
        }
        return { json: { state: black.state, level: black.state === 3 ? 97 : Number(P.phoneblacklevel) } }
      case '/gethuelights':
      case '/sethuelights': {
        if (q('bridge') !== HUE_BRIDGE) return { text: `${u.pathname}: ERROR, bridge not paired` }
        if (u.pathname === '/sethuelights') {
          const want = (q('lights') || '').split(',').filter(Boolean)
          if (want.length === 0) return { text: '/sethuelights: ERROR, invalid values' }
          for (const l of hueLights) l.on = want.includes(l.id) ? '1' : '0'
        }
        return { json: { bridge: HUE_BRIDGE, area: 'AmbiBack 0XFF00507BDF1E', lights: hueLights } }
      }
      case '/setreceiver': {
        const r = receivers.find((x) => x.id === q('id'))
        if (!r || (q('enabled') !== null && !['0', '1'].includes(q('enabled')))) return { text: '/setreceiver: ERROR, invalid value' }
        const bad = setSetup(r, q)
        if (bad) return { text: bad }
        if (q('enabled') !== null) setEnabled(r, q('enabled') === '1')
        return list()
      }
      case '/deletereceiver': {
        const i = receivers.findIndex((x) => x.id === q('id'))
        if (i < 0) return { text: '/deletereceiver: ERROR, invalid value' }
        receivers.splice(i, 1)
        return list()
      }
      case '/searchreceivers':
        search = { state: 1, found: [], polls: 0 }
        return list()
      case '/getlamps':
      case '/setlamp':
      case '/setlamps':
      case '/blinklamp': {
        const id = q('id')
        const bad = { text: `${u.pathname}: ERROR, invalid values` }
        if (!receivers.some((r) => r.id === id)) return bad
        const a = area(id)
        const lampAt = a.lamps.find((l) => String(l.part) === q('part'))
        const num = (k, [lo, hi]) => {
          const n = Number(q(k))
          return Number.isInteger(n) && n >= lo && n <= hi ? n : null
        }
        if (u.pathname === '/setlamp') {
          const keys = Object.keys(LAMP_RANGES).filter((k) => u.searchParams.has(k))
          if (!lampAt || a.state !== 2 || !keys.length || keys.some((k) => num(k, LAMP_RANGES[k]) === null)) return bad
          // An AmbiBack device has its own brightness.
          for (const k of keys) if (k !== 'brightness' || a.kind !== 'ambiback') lampAt[k] = num(k, LAMP_RANGES[k])
        } else if (u.pathname === '/setlamps') {
          const given = [['minbrightness', [0, 50]], ['delay', [0, 1000]], ['smoothing', [-1, 100]]].filter(([k]) => u.searchParams.has(k))
          if (!given.length || given.some(([k, r]) => num(k, r) === null)) return bad
          for (const [k, r] of given) a[k] = num(k, r)
        } else if (u.pathname === '/blinklamp' && !lampAt) return bad
        return lampsOf(id)
      }
      case '/addreceiver': {
        if (u.searchParams.has('key')) {
          const e = search.found.find((f) => f.key === q('key'))
          if (!e) return { text: '/addreceiver: ERROR, invalid value' }
          // Hue and Nanoleaf wait for a button on the lamp first.
          add = { state: e.kind === 'hue' || e.kind === 'nanoleaf' ? 4 : 1, message: e.kind === 'hue' ? 'button_hue' : e.kind === 'nanoleaf' ? 'button_nanoleaf' : '', polls: 0, entry: e }
          return list()
        }
        const kind = q('kind')
        const ip = q('ip') || ''
        if (!['ambiback', 'wled', 'govee', 'nanoleaf'].includes(kind) || !IPV4.test(ip)) return { text: '/addreceiver: ERROR, invalid value' }
        // Nothing answers at addresses ending in .99.
        add = { state: 1, message: '', polls: 0, entry: ip.endsWith('.99') ? null : { kind, ip, name: `${kind} ${ip}` } }
        return list()
      }
      default: return null
    }
  }
}

// What answers a search on the network, and what the Govee account lists (one light with LAN Control off)
const GOVEE_LAN = [
  { ip: '192.168.1.71', id: '1F:80:C5:32:32:36:72:4E', sku: 'H619A' },
  { ip: '192.168.1.72', id: '2A:11:D0:C9:07:55:10:3B', sku: 'H60A1' },
  { ip: '192.168.1.73', id: '4D:33:C1:38:35:30:61:7C', sku: 'H6056' },
]
const GOVEE_ACCOUNT = [
  { id: '1F80C5323236724E', sku: 'H619A', name: 'TV Lightstrip', segments: 15 },
  { id: '2A11D0C90755103B', sku: 'H60A1', name: 'Deckenlampe', segments: 13 },
  { id: '4D33C1383530617C', sku: 'H6056', name: 'Balken', segments: 15 },
  { id: '3C22E1DA18662A4C', sku: 'H6076', name: 'Stehlampe Ecke', segments: 7 },
]
// Segments the firmware knows (goveeModel), before the number of the account
const GOVEE_MODELS = { H619A: 20, H6056: 12 }
const GOVEE_BARS = { barsegments: 6, barsswapped: 0, leftflip: 0, rightflip: 0 }
const GOVEE_SIDES = ['top', 'right', 'bottom', 'left']
const goveePlain = (id) => String(id).toLowerCase().replace(/[:-]/g, '')

/** /getgoveelights and the calls around it (ambiwebserver_api.cpp of the firmware). Returns { json }, { text }, { status } or null. */
function createGovee(profile, P) {
  const slots = [null, null, null, null]
  slots[0] = { ip: '192.168.1.71', id: GOVEE_LAN[0].id, sku: 'H619A', name: 'TV Lightstrip', enabled: 1, mode: 0, brightness: 100, top: 5, right: 2, bottom: 5, left: 3, direction: 7, ...GOVEE_BARS }
  const tests = {}
  let search = { state: 0, polls: 0, found: [] }
  const cloud = { key: '', state: 0, polls: 0, error: '', devices: [] }
  const account = (id) => cloud.devices.find((d) => goveePlain(d.id) === goveePlain(id))
  const askCloud = () => { if (cloud.key) Object.assign(cloud, { state: 1, polls: 0, error: '' }) }
  const list = () => {
    if (search.state === 1 && ++search.polls >= 2) {
      search = { state: 2, polls: 0, found: search.ip ? GOVEE_LAN.filter((l) => l.ip === search.ip) : GOVEE_LAN }
    }
    if (cloud.state === 1 && ++cloud.polls >= 2) {
      if (/BAD/.test(cloud.key)) Object.assign(cloud, { state: 3, error: 'key', devices: [] })
      else Object.assign(cloud, { state: 2, devices: GOVEE_ACCOUNT })
    }
    const live = P.goveesupportenabled === '1' && ['1', '2', '3'].includes(P.ledmode)
    const lights = slots.flatMap((l, slot) => (l ? [{
      slot, ...l, state: live && l.enabled ? 'running' : 'off', answered: l.id ? 1 : 0, fps: live && l.enabled ? Number(P.goveefps) : 0,
      test: Math.max(0, Math.ceil(((tests[slot] || 0) - Date.now()) / 1000)),
    }] : []))
    return { json: {
      lights, search: search.state,
      found: search.found.map((f) => ({ ...f, slot: slots.findIndex((l) => l && l.ip === f.ip) })),
      cloud: { key: cloud.key ? 1 : 0, state: cloud.state, error: cloud.error, devices: cloud.devices },
    } }
  }
  const error = (s) => ({ text: `ERROR, ${s}` })
  /** `l` with the settings of the request, or null when one is out of range. */
  const withParams = (l, q) => {
    const next = { ...l }
    const ranges = { enabled: [0, 1], mode: [0, 2], barsegments: [1, 30], barsswapped: [0, 1], leftflip: [0, 1], rightflip: [0, 1], brightness: [1, 100], top: [0, 128], right: [0, 128], bottom: [0, 128], left: [0, 128], direction: [1, 8] }
    for (const [k, [lo, hi]] of Object.entries(ranges)) {
      if (!q.has(k)) continue
      if (!/^\d{1,3}$/.test(q.get(k)) || Number(q.get(k)) < lo || Number(q.get(k)) > hi) return null
      next[k] = Number(q.get(k))
    }
    if (q.has('name')) next.name = q.get('name').replace(/["\\;<>]/g, '').slice(0, 32)
    const sum = GOVEE_SIDES.reduce((n, s) => n + next[s], 0)
    return sum >= 1 && sum <= 128 ? next : null
  }
  return (u) => {
    const q = u.searchParams
    const ADMIN = ['/goveesearch', '/addgoveelight', '/deletegoveelight', '/setgoveekey', '/goveecloud']
    if (ADMIN.includes(u.pathname) && profile.claimKey && q.get('claimkey') !== profile.claimKey) return { status: 403 }
    const slot = /^[0-3]$/.test(q.get('slot') || '') && slots[Number(q.get('slot'))] ? Number(q.get('slot')) : -1
    switch (u.pathname) {
      case '/getgoveelights': return list()
      case '/goveesearch':
        if (q.has('ip') && !IPV4.test(q.get('ip'))) return error('invalid address')
        search = { state: 1, polls: 0, found: [], ip: q.get('ip') }
        if (cloud.state !== 2) askCloud()
        return list()
      case '/addgoveelight': {
        const ip = q.get('ip') || ''
        if (!IPV4.test(ip)) return error('invalid address')
        let i = slots.findIndex((l) => l && l.ip === ip)
        const fresh = i < 0
        if (fresh) i = slots.indexOf(null)
        if (i < 0) return error('no free slot')
        const seen = search.found.find((f) => f.ip === ip)
        let l = fresh ? { ip, id: '', sku: '', name: '', enabled: 1, mode: 0, brightness: 100, top: 5, right: 3, bottom: 5, left: 3, direction: 7, ...GOVEE_BARS } : slots[i]
        if (seen) l = { ...l, id: seen.id, sku: seen.sku }
        const known = fresh && l.id && account(l.id)
        if (known) l = { ...l, name: known.name }
        const n = fresh && (GOVEE_MODELS[l.sku] || (known && known.segments))
        if (n) {
          const side = Math.floor(n * 3 / 16)
          const rest = n - 2 * side
          l = { ...l, left: side, right: side, bottom: Math.floor(rest / 2), top: rest - Math.floor(rest / 2), barsegments: Math.max(1, Math.floor(n / 2)) }
          if (l.sku === 'H6056') l.mode = 2
        }
        const next = withParams(l, q)
        if (!next) return error('invalid value')
        slots[i] = next
        return list()
      }
      case '/setgoveelight': {
        if (slot < 0) return error('invalid slot')
        const next = withParams(slots[slot], q)
        if (!next) return error('invalid value')
        slots[slot] = next
        return list()
      }
      case '/testgoveelight':
        if (slot < 0) return error('invalid slot')
        if (slots[slot].mode !== 2) return error('only for two bars')
        tests[slot] = Date.now() + 15000
        return list()
      case '/deletegoveelight':
        if (slot < 0) return error('invalid slot')
        slots[slot] = null
        return list()
      case '/setgoveekey': {
        const k = (q.get('key') ?? '?').trim()
        if (k && !/^[A-Za-z0-9-]{8,64}$/.test(k)) return error('invalid key')
        Object.assign(cloud, { key: k, state: 0, polls: 0, error: '', devices: [] })
        askCloud()
        return list()
      }
      case '/goveecloud':
        if (!cloud.key) return error('no key')
        askCloud()
        return list()
      default: return null
    }
  }
}

// Status values that move a little on every call, like a running device.
function wave(period, amp) {
  return Math.sin((Date.now() / 1000 / period) * Math.PI * 2) * amp
}
function liveStatus(profile, P) {
  const r = (n) => String(Math.round(n))
  const jitter = (a) => (Math.random() - 0.5) * 2 * a
  const s = {
    devicename: P.devicename, deviceip: P.deviceip, videostatus: profile.noCam ? 'connected' : 'disconnected',
    modestatus: profile.noCam ? 'Video' : 'Cam', wifinetwork: 'Heimnetz', wifirssi: r(-58 + wave(40, 4) + jitter(2)),
    ledfps: '0', netfps: '0', netdrpfps: '0',
    freemem: r(60000 + wave(90, 3000)), freeheap: r(91000 + wave(90, 4000) + jitter(800)), freepsram: profile.noCam ? '0' : r(3900000 + jitter(2000)),
    cpufreq: '240', cpuxtalfreq: '40', cpunumtasks: '15',
  }
  if (profile.noCam) {
    const net = 30 + wave(25, 6) + jitter(2)
    Object.assign(s, { ledfps: r(net * 3.2 + jitter(4)), netfps: r(net), netdrpfps: r(Math.max(0, wave(17, 3) + jitter(1.5))) })
  } else {
    const cam = 38 + wave(30, 2) + jitter(1)
    Object.assign(s, { ledfps: P.ambibackrelayto ? '0' : r(cam * 3), camfps: r(cam), blkscnds: '0', camavrout: r(40 + wave(50, 10)), camavrin: r(38 + wave(50, 12)), camaecvalue: r(Number(P.camaecvalue) + wave(60, 80)), camagcgain: r(3 + wave(60, 1)) })
  }
  if (profile.type.includes('Bridge')) Object.assign(s, { hueenabled: '1', huefps: r(30 + wave(20, 4) + jitter(1)), huestatus: 'connected', hueerror: '' })
  s.finished = '0'
  return s
}

// A drawn camera picture: a TV in a room, slightly skewed like a real camera view.
const CAM_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">',
  '<rect width="320" height="240" fill="#6b625a"/><rect y="170" width="320" height="70" fill="#4a4038"/>',
  '<polygon points="58,52 262,46 268,190 52,196" fill="#111"/>',
  '<polygon points="66,60 254,55 259,182 61,187" fill="#2b5f9e"/>',
  '<circle cx="200" cy="100" r="26" fill="#f2c14e"/><polygon points="61,187 140,120 200,160 259,182" fill="#3c8d4f"/>',
  '</svg>',
].join('')
const DETECTED = { 0: { x: '19', y: '23' }, 1: { x: '81', y: '20' }, 2: { x: '17', y: '80' }, 3: { x: '83', y: '78' } }

const DEFAULTS = {
  deviceversion: '0.5.240', vertical: '18', horizontal: '32', direction: '1',
  sidetop: '1', sideleft: '1', sideright: '1', sidebottom: '1',
  sidetopbrightness: '100', sideleftbrightness: '100', siderightbrightness: '100', sidebottombrightness: '100',
  framelength: '10', framedelay: '40', framesmoothing: '1', motionpreset: '2',
  colorred: '255', colorgreen: '255', colorblue: '255', colorpreset: '1',
  colorboost: '0', colorboostbalance: '50', colorboostmin: '0', colorboostred: '100', colorboostgreen: '100', colorboostblue: '100', colorboostthreshold: '0',
  brightnesspreset: '3', colorvaluegain: '100', brightness: '255', minimumluminosity: '0', restorelastledmode: '0',
  ambientpreset: '0', ambientspeed: '5', ambientintensity: '80', ambienthealthintensity: '80',
  cammode: '2', camresolution: '4', camdetaillevel: '15', campreset: '3', camexposurepreset: '2', caminnerpreset: '3',
  caminnerhori: '0.15', caminnervert: '0.15',
  camcolorcorred: '100', camcolorcorgreen: '100', camcolorcorblue: '100', camawhitebalance: '1', camawbgaincontrol: '1', camwbmode: '2',
  camsmoothmaxframes: '4', camsmoothmaxdiff: '128', camadptexp: '1', camwhiteactthreshold: '200', camwhiteminamount: '10', camaecmaxvalue: '1200', camaecvalue: '300',
  camadaptivechangepercent: '10', camwhitebeforeactthreshold: '16', camadaptivechangedelay: '100', camadptgainmax: '8', camadptgaindown: '32', camadptgainup: '64',
  camcoloractivationthreshold: '16', camminpixelamount: '5', camcolorblackthresholdsmoothing: '4', camcolorblackremovethreshold: '16',
  camwpc: '1', camlenc: '1', camrawgma: '1', camaec: '1', camdcw: '1', camquality: '12', camfreq: '10', camfbcount: '2', camperformance: '5',
  deviceid: 'AB12CD', devicemac: '24:6F:28:AB:12:CD', deviceip: '192.168.1.50', buttonmode: '0', wififailhandling: '0', ambibackrelayto: '', ambibackrelaymode: '1',
  wifino11b: '0', wifino11n: '0', fadesmooth: '0', relaypace: '1', relaypacebadms: '120', relaypacegoodms: '50', relaymaxfps: '0',
  goveesupportenabled: '1', goveefps: '25', goveemaxlights: '4', goveemaxsegments: '128',
}

// Firmware ranges for the Light page (ambiwebserver_api.cpp).
const RANGES = {
  brightness: [0, 255], minimumluminosity: [0, 255], colorvaluegain: [0, 500],
  colorboost: [0, 255], colorboostbalance: [0, 100], colorboostmin: [0, 255], colorboostthreshold: [0, 255],
  colorboostred: [0, 255], colorboostgreen: [0, 255], colorboostblue: [0, 255],
  ambientpreset: [0, 15], ambientspeed: [1, 10], ambientintensity: [1, 100], ambienthealthintensity: [1, 100],
  goveesupport: [0, 1], goveefps: [5, 30],
  framesmoothing: [0, 8], framelength: [10, 100], framedelay: [10, 500],
}
const PROTECTED = new Set(['setwififail', 'setrelaymode', 'setrelaytarget', 'setrelaytodirect', 'setdebugserial', 'setdebugsyslog', 'setwifiapenable', 'setprovisioningenable', 'sethuebridgeip', 'setrelaypace', 'setrelaypacebadms', 'setrelaypacegoodms', 'setrelaymaxfps', 'setwifino11b', 'setwifino11n'])
const PRESETS = {
  colorpreset: { 1: { colorboost: 0, colorboostmin: 0, colorboostthreshold: 0 }, 2: { colorboost: 20, colorboostmin: 12, colorboostthreshold: 8 }, 3: { colorboost: 50, colorboostmin: 16, colorboostthreshold: 8 }, 4: { colorboost: 100, colorboostmin: 16, colorboostthreshold: 8 } },
  brightnesspreset: { 1: { brightness: 255, colorvaluegain: 50 }, 2: { brightness: 255, colorvaluegain: 75 }, 3: { brightness: 255, colorvaluegain: 100 }, 4: { brightness: 255, colorvaluegain: 150 }, 5: { brightness: 255, colorvaluegain: 200 }, 6: { brightness: 255, colorvaluegain: 500 } },
  caminnerpreset: { 1: { caminnerhori: '0.08', caminnervert: '0.08' }, 2: { caminnerhori: '0.12', caminnervert: '0.12' }, 3: { caminnerhori: '0.15', caminnervert: '0.15' }, 4: { caminnerhori: '0.2', caminnervert: '0.2' }, 5: { caminnerhori: '0.3', caminnervert: '0.3' } },
  campreset: {},
  camexposurepreset: {},
  motionpreset: { 1: { framesmoothing: 0, framelength: 10, framedelay: 10 }, 2: { framesmoothing: 1, framelength: 10, framedelay: 40 }, 3: { framesmoothing: 2, framelength: 10, framedelay: 50 }, 4: { framesmoothing: 2, framelength: 10, framedelay: 60 }, 5: { framesmoothing: 3, framelength: 10, framedelay: 70 } },
}

export function makeParams(profile) {
  if (profile.phone) {
    return {
      devicetype: profile.type, ...PHONE_PARAMS, devicename: profile.name, ledmode: profile.mode,
      camerapoint: { 0: { x: '25', y: '25' }, 1: { x: '75', y: '25' }, 2: { x: '25', y: '75' }, 3: { x: '75', y: '75' } },
      claimed: profile.claimKey ? '1' : '0', finished: '0',
    }
  }
  const p = {}
  for (const n of names) p[n] = n in DEFAULTS ? DEFAULTS[n] : (/(ip|url|server|ssid|pass|user|name|type)$/.test(n) ? '' : '0')
  p.devicetype = profile.type
  p.devicename = profile.name
  p.ledmode = profile.mode
  if (!profile.govee) for (const k of Object.keys(p)) if (/^govee/.test(k)) delete p[k]
  if (profile.version) p.deviceversion = profile.version
  if (profile.govee) p.wifiswitch = '1'
  // The firmware catalog (releases.json) is served by the mock itself, like GitHub Pages
  p.firmwarebaseurl = profile.noCamdetect ? '' : `http://127.0.0.1:${profile.port}/firmware/esp32/ttgo`
  if (profile.noCam) {
    for (const k of Object.keys(p)) if (/^cam/.test(k)) delete p[k]
  } else {
    p.camerapoint = { 0: { x: '15', y: '20' }, 1: { x: '85', y: '18' }, 2: { x: '12', y: '82' }, 3: { x: '88', y: '84' } }
  }
  p.devicemac = profile.mac || `24:6F:28:00:00:${String(profile.port % 100).padStart(2, '0')}`
  return p
}

// Firmware catalog of GitHub Pages (scripts/firmware-catalog.mjs), newest first
const RELEASES = {
  schema: 1,
  releases: [
    { version: '0.5.245', tag: 'v0.5.245', date: '2026-12-20', url: 'https://github.com/ambiback/ambiback-firmware/releases/tag/v0.5.245', devices: ['ttgo', 'm5cams3'],
      notes: [
        "## What's Changed",
        '* feat(ambient): new evening scene by @alorbach in https://github.com/ambiback/ambiback-firmware/pull/30',
        '* fix(wifi): reconnect after a router restart by @alorbach in https://github.com/ambiback/ambiback-firmware/pull/31',
        '',
        '**Full Changelog**: https://github.com/ambiback/ambiback-firmware/compare/v0.5.240...v0.5.245',
      ].join('\n') },
    { version: '0.5.240', tag: 'v0.5.240', date: '2026-12-10', url: 'https://github.com/ambiback/ambiback-firmware/releases/tag/v0.5.240', devices: ['ttgo'],
      notes: "## What's Changed\n* fix(cam): steadier colours in dark scenes by @alorbach in https://github.com/ambiback/ambiback-firmware/pull/25" },
    { version: '0.5.231', tag: 'v0.5.231', date: '2026-11-25', url: 'https://github.com/ambiback/ambiback-firmware/releases/tag/v0.5.231', devices: ['ttgo'], notes: '' },
    { version: '0.5.250', tag: 'v0.5.250', date: '2026-12-24', url: '', devices: ['naked'], notes: '' },
  ],
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' }

export function createMock(profile, peers = []) {
  const P = makeParams(profile)
  const log = []
  let lastCamJpg = 0
  let detect = { state: 0, message: '', polls: 0 }
  let update = null
  const hueLights = {}
  const wifi = { main: 'Heimnetz', backup: '', state: '', reason: '', new: '', start: Date.now() - 3600000, until: 0 }
  const wifiJson = (error = '') => ({ success: error ? 0 : 1, error, ssid: wifi.main, main: wifi.main, backup: wifi.backup, onbackup: 0, state: wifi.state, new: wifi.new, reason: wifi.reason, uptime: Math.floor((Date.now() - wifi.start) / 1000) })
  const claimed = (u) => profile.claimKey && u.searchParams.get('claimkey') !== profile.claimKey
  const phone = profile.phone ? createPhone(profile, P) : null
  const govee = profile.govee ? createGovee(profile, P) : null
  const server = http.createServer((req, res) => {
    const forbidden = () => {
      res.writeHead(403, { 'content-type': 'application/json', 'access-control-allow-origin': '*' })
      res.end(JSON.stringify({ success: '0', status: 0, error: 'device_claimed', message: 'Device key required' }))
    }
    const u = new URL(req.url, 'http://mock')
    const head = (type) => ({ 'content-type': type, 'access-control-allow-origin': '*', 'cache-control': 'no-store' })
    const text = (s) => { res.writeHead(200, head('text/plain')); res.end(s) }
    const json = (o) => { res.writeHead(200, head('application/json')); res.end(JSON.stringify(o)) }
    const answer = () => {
      if (/^\/(set|get|delete|search|add|check|cam)/.test(u.pathname) && (phone || u.pathname.startsWith('/set') || /govee/.test(u.pathname))) log.push(u.pathname + u.search)
      const own = (phone || govee || (() => null))(u)
      if (own) {
        if (own.status === 403) return forbidden()
        if (own.status) { res.writeHead(own.status, head('text/plain')); return res.end('Not found') }
        return own.json ? json(own.json) : text(own.text)
      }
      switch (u.pathname) {
        case '/getparamatersasjson': return json(P)
        case '/getstatusasjson': return json(liveStatus(profile, P))
        case '/discover': return json(peers.filter((d) => d.DeviceMAC !== P.devicemac))
        case '/reboot':
        case '/startwps':
          if (claimed(u)) return forbidden()
          return text(`${u.pathname}: OK`)
        case '/firmware/releases.json': return json(RELEASES)
        case '/getfirmwareindex':
          if (!P.firmwarebaseurl) break
          return json({ major: 0, minor: 5, build: 245, allowdowngrade: 1, downgradebuilds: [{ major: 0, minor: 5, build: 231 }], allowbeta: 1, betabuilds: [{ major: 0, minor: 6, build: 1 }] })
        case '/autoupdate':
          if (claimed(u)) return forbidden()
          update = { polls: 0, version: u.searchParams.get('version') }
          return json({ status: 1 })
        case '/updatestatus':
          if (!update) return json({ status: 0 })
          if (++update.polls < 3) return json({ status: 1 })
          P.deviceversion = update.version
          update = null
          return json({ status: 0, reboot: 1 })
        case '/getscannetworksasjson': return json({ networks: { 0: { SSID: 'Heimnetz', RSSI: '-52', ENC: '3' }, 1: { SSID: 'DreamScreen-1234', RSSI: '-60', ENC: '0' }, 2: { SSID: 'Arbeitszimmer', RSSI: '-71', ENC: '3' }, 3: { SSID: 'Heimnetz', RSSI: '-80', ENC: '3' } } })
        case '/getwifi': {
          if (wifi.until && Date.now() < wifi.until) return req.destroy()   // restarting
          wifi.until = 0
          return json(wifiJson())
        }
        case '/setwifi': {
          if (claimed(u)) return forbidden()
          let body = ''
          req.on('data', (d) => { body += d })
          req.on('end', () => {
            const f = new URLSearchParams(body)
            const ssid = f.get('ssid') || ''
            const password = f.get('password')
            if (password == null && ![wifi.main, wifi.backup].includes(ssid)) return json(wifiJson('password missing'))
            json(wifiJson())
            // Every password but "wrongpass" works
            const ok = password !== 'wrongpass'
            if (ok && ssid !== wifi.main) { wifi.backup = wifi.main; wifi.main = ssid }
            Object.assign(wifi, { new: ssid, state: ok ? 'ok' : 'failed', reason: ok ? '' : 'password', until: Date.now() + 2000, start: Date.now() })
          })
          return undefined
        }
        case '/refresh_hue_devices':
        case '/refresh_dreamscreen_devices':
        case '/dreamscreenaddtonetwork':
          return text(`${u.pathname}: OK`)
        case '/controllersettings_hue.js': {
          const id = u.searchParams.get('id') || ''
          const l = hueLights[id] || { enabled: false, zones: {} }
          const z = Array.from({ length: 12 }, (_, i) => `hueVars['${id}'].zones[${i}] = ${Boolean(l.zones[i])};`).join('\n')
          return text(`hueVars['${id}'].enabled = ${l.enabled};\n${z}\nhueVars['${id}'].colbrightness = '${l.colbrightness || 255}';\nhueVars['${id}'].colcorred = '100';\nhueVars['${id}'].colcorgreen = '100';\nhueVars['${id}'].colcorblue = '100';`)
        }
        case '/cam.mjpeg': {
          // The live video of a camera or a phone: the camera picture five times a second, with a frame counter
          if (profile.noCam) break
          res.writeHead(200, { ...head('multipart/x-mixed-replace; boundary=frame') })
          let n = 0
          const send = () => {
            const svg = Buffer.from(CAM_SVG.replace('</svg>', `<text x="8" y="232" font-size="14" fill="#fff">${n++}</text></svg>`))
            res.write(`--frame\r\nContent-Type: image/svg+xml\r\nContent-Length: ${svg.length}\r\n\r\n`)
            res.write(svg)
            res.write('\r\n')
          }
          send()
          const timer = setInterval(send, 200)
          req.on('close', () => clearInterval(timer))
          return undefined
        }
        case '/cam.jpg':
          if (profile.noCam) break
          // Like the firmware: one picture per second
          if (!profile.phone) {
            if (Date.now() - lastCamJpg < 1000) {
              res.writeHead(503, head('text/plain'))
              return res.end('ERROR: TOO FREQUENT - wait a few seconds')
            }
            lastCamJpg = Date.now()
          }
          res.writeHead(200, head('image/svg+xml'))
          return res.end(CAM_SVG)
        case '/setcamerapoint': {
          const point = Number(u.searchParams.get('point'))
          const left = Number(u.searchParams.get('left'))
          const top = Number(u.searchParams.get('top'))
          if (!P.camerapoint || !(point >= 1 && point <= 4 && left >= 0 && left <= 100 && top >= 0 && top <= 100)) return text('ERROR, invalid values')
          P.camerapoint[point - 1] = { x: String(left), y: String(top) }
          return text(`Successfully set point ${point} to x ${left} y ${top} `)
        }
        case '/setcolormode': {
          const m = Number(u.searchParams.get('mode'))
          if (!(m >= 0 && m <= 5)) return text('/setcolormode: ERROR, invalid MODE.')
          P.ledmode = String(m)
          return text(`/setcolormode: Switched to MODE${m}`)
        }
        case '/setcolor': {
          const c = u.searchParams.get('color') || ''
          if (c.length !== 8) return text('/setcolor: ERROR, colors invalid string to short')
          P.ledmode = '2'
          return text(`/setcolor: Successfully set Colorcode to ${c}`)
        }
        case '/setpreset': {
          const key = (u.searchParams.get('param') || '').replace(/^set/, '')
          const v = u.searchParams.get('value')
          if (!(key in PRESETS) && key !== 'ambientpreset') return text(`console.log("ERROR, unknown request URL set${key}");`)
          P[key] = v
          Object.assign(P, PRESETS[key]?.[v] || {})
          return text(`// Changed ${key} to ${v}`)
        }
        case '/setparam': {
          const param = u.searchParams.get('param') || ''
          if (u.searchParams.has('id') && param.startsWith('sethuelight')) {
            const id = u.searchParams.get('id')
            const l = (hueLights[id] = hueLights[id] || { enabled: false, zones: {} })
            const val = u.searchParams.get('value')
            if (param === 'sethuelightenable') l.enabled = val === '1'
            else if (param === 'sethuelightzone') l.zones[u.searchParams.get('zone')] = val === '1'
            else l[param.replace('sethuelight', '')] = val
            return text(`/setparam: Successfully set ${param}`)
          }
          const key = param.replace(/^set/, '')
          const v = u.searchParams.get('value')
          if (profile.claimKey && PROTECTED.has(param) && u.searchParams.get('claimkey') !== profile.claimKey) {
            res.writeHead(403, head('application/json'))
            return res.end(JSON.stringify({ success: '0', status: 0, error: 'device_claimed', message: 'Device key required' }))
          }
          const ALIAS = { relaytarget: 'ambibackrelayto', relaymode: 'ambibackrelaymode', relaytodirect: 'ambibackrelaydirect', topbrightness: 'sidetopbrightness', rightbrightness: 'siderightbrightness', bottombrightness: 'sidebottombrightness', leftbrightness: 'sideleftbrightness', wififail: 'wififailhandling' }
          const fromSchema = PARAMS.find((p) => p.write === param)
          const real = ALIAS[key] || (fromSchema && fromSchema.key) || key
          if (fromSchema && fromSchema.writeOnly) return text(`/setparam: Changed ${param} to ${v}`)
          if (!(real in P)) return text(`/setparam: ERROR, unknown parameter ${param}`)
          const r = RANGES[key]
          const n = Number(v)
          if (r && !(n >= r[0] && n <= r[1])) return text('/setparam: ERROR, invalid value')
          if (key === 'framedelay' && n < Number(P.framelength)) return text(`/setparam: ERROR, invalid value ${v}`)
          P[real] = fromSchema && fromSchema.scale ? String(Number(v) / fromSchema.scale) : String(v)
          return text(`/setparam: Successfully set new value ${v}`)
        }
        case '/ui': {
          // Loader page as proposed for the firmware (docs/device-loader.html).
          const from = u.searchParams.get('ui') || ''
          const page = fs.readFileSync(path.join(root, 'docs/device-loader.html'), 'utf8')
            .replace('https://ambiback.github.io/ambiback-ui/device.js', from ? `${from}/device.js` : '/device.js')
          res.writeHead(200, head('text/html; charset=utf-8'))
          return res.end(page)
        }
        case '/camdetect':
          if (profile.noCamdetect || profile.noCam) break
          if (u.searchParams.has('start')) detect = { state: 1, message: '', polls: 0 }
          else if (detect.state === 1 && ++detect.polls >= 2) {
            if (profile.detectFails) detect = { state: 3, message: 'TV edge not found on the left side' }
            else {
              P.camerapoint = JSON.parse(JSON.stringify(DETECTED))
              detect = { state: 2, message: 'TV corners detected' }
            }
          }
          return json({ state: detect.state, message: detect.message })
        default:
      }
      const file = path.join(root, 'dist', decodeURIComponent(u.pathname.endsWith('/') ? `${u.pathname}index.html` : u.pathname))
      if (file.startsWith(path.join(root, 'dist')) && fs.existsSync(file) && fs.statSync(file).isFile()) {
        res.writeHead(200, head(MIME[path.extname(file)] || 'application/octet-stream'))
        return res.end(fs.readFileSync(file))
      }
      res.writeHead(404, head('text/plain'))
      res.end('Not found')
    }
    if (profile.delay) setTimeout(answer, profile.delay)
    else answer()
  })
  return { server, params: P, log, hueLights }
}

/** Simulated Hue bridge: pairing (POST /api), 20 colour lights and a white one in rooms, blink (PUT state). */
export function createHueBridge() {
  const color = (name, room, product = 'Hue color lamp') => ({ name, room, type: 'Extended color light', productname: product })
  const list = [
    color('Stehlampe', 'Wohnzimmer'), color('Lightstrip', 'Wohnzimmer', 'Hue lightstrip plus'),
    color('TV links', 'Wohnzimmer', 'Hue play'), color('TV rechts', 'Wohnzimmer', 'Hue play'), color('Sofa', 'Wohnzimmer'),
    color('Regal oben', 'Wohnzimmer', 'Hue lightstrip plus'), color('Regal unten', 'Wohnzimmer', 'Hue lightstrip plus'),
    color('Esstisch 1', 'Essen'), color('Esstisch 2', 'Essen'), color('Esstisch 3', 'Essen'),
    color('Küche Zeile', 'Küche', 'Hue lightstrip plus'), color('Küche Decke', 'Küche'),
    color('Bett links', 'Schlafzimmer'), color('Bett rechts', 'Schlafzimmer'), color('Schrank', 'Schlafzimmer', 'Hue lightstrip plus'),
    color('Schreibtisch', 'Büro'), color('Monitor', 'Büro', 'Hue play'),
    color('Bad Spiegel', 'Bad'), color('Gartenlicht', ''), color('Balkon', ''),
    { name: 'Flur', room: '', type: 'Dimmable light', productname: 'Hue white lamp' },
  ]
  const lights = {}
  list.forEach((l, i) => {
    const key = String(i + 1)
    lights[key] = { name: l.name, type: l.type, productname: l.productname, uniqueid: `00:17:88:01:00:aa:bb:${String(i + 1).padStart(2, '0')}-0b` }
  })
  const groups = { 1: { name: 'AmbiBack Entertainment', type: 'Entertainment', class: 'TV', lights: ['3', '4'] } }
  for (const room of [...new Set(list.map((l) => l.room).filter(Boolean))]) {
    groups[Object.keys(groups).length + 1] = { name: room, type: 'Room', class: 'Living room', lights: list.flatMap((l, i) => (l.room === room ? [String(i + 1)] : [])) }
  }
  const blinks = []
  const server = http.createServer((req, res) => {
    const head = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' }
    if (req.method === 'OPTIONS') { res.writeHead(204, head); return res.end() }
    const u = new URL(req.url, 'http://bridge')
    res.writeHead(200, head)
    if (req.method === 'POST' && u.pathname === '/api') return res.end(JSON.stringify([{ success: { username: 'mock-user', clientkey: 'MOCKCLIENTKEY' } }]))
    if (/^\/api\/[^/]+\/lights$/.test(u.pathname)) return res.end(JSON.stringify(lights))
    if (/^\/api\/[^/]+\/groups$/.test(u.pathname)) return res.end(JSON.stringify(groups))
    const st = u.pathname.match(/^\/api\/[^/]+\/lights\/([^/]+)\/state$/)
    if (req.method === 'PUT' && st) {
      if (!lights[st[1]]) return res.end(JSON.stringify([{ error: { type: 3, description: 'resource not available' } }]))
      blinks.push(st[1])
      return res.end(JSON.stringify([{ success: { [`/lights/${st[1]}/state/alert`]: 'select' } }]))
    }
    if (u.pathname === '/blinks') return res.end(JSON.stringify(blinks))
    res.end('[]')
  })
  return server
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const [only, portArg] = process.argv.slice(2)
  const list = only ? [[only, { ...PROFILES[only], port: Number(portArg) || PROFILES[only]?.port }]] : Object.entries(PROFILES)
  // Every mock "discovers" the others, like UDP discovery on a real network.
  // Like the firmware: newer builds send DeviceType, old firmware none.
  const discoverType = (p) => (p.type.includes('CAM') ? 'AmbiBack_Cam_tm_Controller' : p.type.includes('Bridge') ? 'AmbiBack_Bridge_Controller' : 'AmbiBack_LED_Controller')
  // A phone is no relay target: it is left out of the others' /discover.
  const peers = list.filter(([, p]) => p && !p.phone).map(([, p]) => ({ DeviceName: p.name, DeviceIP: `127.0.0.1:${p.port}`, DeviceMAC: `24:6F:28:00:00:${String(p.port % 100).padStart(2, '0')}`, DeviceVersion: p.version || '0.5.240', ...(p.noCamdetect ? {} : { DeviceType: discoverType(p) }) }))
  for (const [name, profile] of list) {
    if (!profile || !profile.type) {
      console.error(`Unknown profile ${name}. Use one of: ${Object.keys(PROFILES).join(', ')}`)
      process.exit(1)
    }
    createMock(profile, peers).server.listen(profile.port, '127.0.0.1', () => {
      console.log(`${name.padEnd(8)} http://127.0.0.1:${profile.port}/`)
    })
  }
  if (!only) createHueBridge().listen(8095, '127.0.0.1', () => console.log('huebridge 127.0.0.1:8095'))
}

export { PROFILES }
