// The API layer against the mock device over real HTTP.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createMock, PROFILES } from '../dev/mock-device.mjs'
import { createDeviceClient } from '../src/api/device.js'
import { goveeBusy, readGovee } from '../src/lib/govee.js'
import { deriveCaps } from '../src/state/caps.js'

const servers = []
async function start(name) {
  const mock = createMock(PROFILES[name])
  await new Promise((r) => mock.server.listen(0, '127.0.0.1', r))
  servers.push(mock.server)
  const { port } = mock.server.address()
  return { mock, client: createDeviceClient({ baseUrl: `http://127.0.0.1:${port}`, pageProtocol: 'http:' }) }
}

let cam
let led
let claimed
beforeAll(async () => {
  cam = await start('cam')
  led = await start('led')
  claimed = await start('claimed')
})
afterAll(() => servers.forEach((s) => s.close()))

describe('mock device', () => {
  it('reports capabilities per profile', async () => {
    expect(deriveCaps(await cam.client.getParams())).toMatchObject({ camera: true, ambient: true, scenes: true })
    expect(deriveCaps(await led.client.getParams())).toMatchObject({ camera: false, ambient: true })
  })

  it('starts an ambient scene on a camera device', async () => {
    cam.mock.log.length = 0
    await cam.client.setMode(2)
    await cam.client.setParam('setambientpreset', 1)
    expect(cam.mock.log).toEqual(['/setcolormode?mode=2', '/setparam?param=setambientpreset&value=1'])
    const p = await cam.client.getParams()
    expect(p.ledmode).toBe('2')
    expect(p.ambientpreset).toBe('1')
  })

  it('surfaces firmware range errors', async () => {
    await expect(led.client.setParam('setframesmoothing', 30)).rejects.toMatchObject({ kind: 'device' })
    await expect(led.client.setParam('setframedelay', 5)).rejects.toMatchObject({ kind: 'device' })
  })

  it('applies presets', async () => {
    await led.client.setPreset('setcolorpreset', 3)
    const p = await led.client.getParams()
    expect(p.colorpreset).toBe('3')
    expect(p.colorboost).toBe(50)
  })

  it('rejects protected writes on claimed devices without the key', async () => {
    await expect(claimed.client.setParam('setwififail', 1)).rejects.toMatchObject({ kind: 'claimed' })
    const withKey = createDeviceClient({ baseUrl: claimed.client.baseUrl, pageProtocol: 'http:', getClaimKey: () => 'test-key' })
    await expect(withKey.setParam('setwififail', 1)).resolves.toMatch(/Successfully/)
  })
})

describe('camera endpoints', () => {
  it('moves a corner and detects corners', async () => {
    await cam.client.setCameraPoint(1, 22, 33)
    let p = await cam.client.getParams()
    expect(p.camerapoint[0]).toEqual({ x: '22', y: '33' })
    expect(await cam.client.camDetect(true)).toMatchObject({ state: 1 })
    await cam.client.camDetect(false)
    const done = await cam.client.camDetect(false)
    expect(done.state).toBe(2)
    p = await cam.client.getParams()
    expect(p.camerapoint[0]).toEqual({ x: '19', y: '23' })
  })

  it('reports a missing /camdetect as null on old firmware', async () => {
    const old = await start('old')
    expect(await old.client.camDetect(false)).toBeNull()
  })

  it('reports a failed detection', async () => {
    const fail = await start('camfail')
    await fail.client.camDetect(true)
    await fail.client.camDetect(false)
    expect(await fail.client.camDetect(false)).toMatchObject({ state: 3 })
  })
})

describe('phone (app AmbiBack Cam)', () => {
  let phone
  let locked
  const withKey = (key) => createDeviceClient({ baseUrl: locked.client.baseUrl, pageProtocol: 'http:', getClaimKey: () => key, keyOnAll: () => true })
  beforeAll(async () => {
    phone = await start('phone')
    locked = await start('phonekey')
  })

  it('is a phone with lamps and without the firmware features', async () => {
    const p = await phone.client.getParams()
    expect(p.phone).toBe('1')
    expect(deriveCaps(p)).toMatchObject({ phone: true, lamps: true, keyOnAll: false, phoneLicense: true, phoneSetKey: true, camera: true, ambient: false, hue: false, relay: false, tvPage: false })
    const s = await phone.client.getStatus()
    expect(s).toMatchObject({ modestatus: 'Cam', license: 'limited', cooling: '0', tvon: '1' })
    expect(Number(s.battery)).toBeGreaterThan(0)
    expect(s.freeheap).toBeUndefined()
    expect(await phone.client.discover()).toEqual([])
  })

  it('only pauses and resumes the light', async () => {
    await expect(phone.client.setMode(2)).rejects.toMatchObject({ kind: 'device' })
    await phone.client.setMode(0)
    expect((await phone.client.getParams()).ledmode).toBe('0')
    expect((await phone.client.getStatus()).modestatus).toBe('Off')
    await phone.client.setMode(3)
    expect((await phone.client.getParams()).ledmode).toBe('3')
  })

  it('reports its live state, five minutes of history and the sector colours', async () => {
    const s = await phone.client.getStatus()
    expect(s).toMatchObject({ phonestate: 'on', phoneframe: '320x240', phonecores: '8', phonecorners: 'ok' })
    const h = await phone.client.getLiveHistory()
    expect(h.samples).toHaveLength(300)
    expect(h.samples[0].t).toBe(-299)
    expect(h.samples[299]).toMatchObject({ t: 0, fps: expect.any(Number), cpu: expect.any(Number) })
    const c = await phone.client.getSectorColors()
    expect(c.colors).toHaveLength(36)
    expect(c.layout).toMatchObject({ top: 9, right: 9, bottom: 9, left: 9 })
    // A phone with a key wants it here too; the firmware has no such paths
    await expect(locked.client.getLiveHistory()).rejects.toMatchObject({ kind: 'claimed' })
  })

  it('takes the analysed picture edge as preset 1..5 like the firmware', async () => {
    expect((await phone.client.getParams()).caminnerpreset).toBe('3')
    await phone.client.setPreset('setcaminnerpreset', 5)
    expect((await phone.client.getParams()).caminnerpreset).toBe('5')
    await expect(phone.client.setPreset('setcaminnerpreset', 6)).rejects.toMatchObject({ kind: 'device' })
    await expect(phone.client.setPreset('setcaminnerpreset', 999)).rejects.toMatchObject({ kind: 'device' })
    await phone.client.setPreset('setcaminnerpreset', 3)
    expect((await phone.client.getParams()).caminnerpreset).toBe('3')
  })

  it('takes the picture edge per side; the shared level is custom while they differ', async () => {
    await phone.client.setParam('setphoneareavert', 5)
    expect(await phone.client.getParams()).toMatchObject({ phoneareahori: '3', phoneareavert: '5', caminnerpreset: '999' })
    await phone.client.setParam('setphoneareavert', 3)
    expect((await phone.client.getParams()).caminnerpreset).toBe('3')
    await phone.client.setPreset('setcaminnerpreset', 2)
    expect(await phone.client.getParams()).toMatchObject({ phoneareahori: '2', phoneareavert: '2', caminnerpreset: '2' })
    await expect(phone.client.setParam('setphoneareahori', 6)).rejects.toMatchObject({ kind: 'device' })
    await phone.client.setPreset('setcaminnerpreset', 3)
  })

  it('takes its own settings in their ranges and refuses the firmware ones', async () => {
    await phone.client.setParam('setphonesmoothing', 55)
    await phone.client.setParam('setphoneexposure', -12)
    await phone.client.setParam('setbrightness', 0)
    await phone.client.setParam('setdevicename', 'Mein Handy')
    await phone.client.setPreset('setbrightnesspreset', 3) // accepted and ignored
    expect(await phone.client.getParams()).toMatchObject({ phonesmoothing: '55', phoneexposure: '-12', brightness: '0', devicename: 'Mein Handy', brightnesspreset: '999' })
    await expect(phone.client.setParam('setphoneexposure', 13)).rejects.toMatchObject({ kind: 'device' })
    await expect(phone.client.setParam('setphoneoffthreshold', 4)).rejects.toMatchObject({ kind: 'device' })
    await expect(phone.client.setParam('setambientpreset', 1)).rejects.toMatchObject({ kind: 'device' })
    await expect(phone.client.setParam('setcammode', 1)).rejects.toMatchObject({ kind: 'device' })
    await expect(phone.client.reboot()).rejects.toMatchObject({ kind: 'http' })
    await expect(phone.client.firmwareIndex()).rejects.toMatchObject({ kind: 'http' })
  })

  it('sets the two light bars of a Govee lamp', async () => {
    const c = phone.client
    const id = 'govee:aabbccddeeff0011'
    const govee = () => c.getReceivers().then((d) => d.receivers.find((r) => r.id === id))
    expect(await govee()).toMatchObject({ twobars: '1', single: '0', bars: { segments: '6', barsswapped: '0' } })
    expect((await govee()).layout).toBeUndefined()
    await c.setReceiverValues(id, { barsegments: 8, leftflip: 1, test: 1 })
    expect((await govee()).bars).toMatchObject({ segments: '8', leftflip: '1' })
    // Segments around the TV: the layout instead of the bars, which are kept
    await c.setReceiverValues(id, { twobars: 0 })
    expect(await govee()).toMatchObject({ twobars: '0', layout: { horizontal: '3' } })
    expect((await govee()).bars).toBeUndefined()
    await expect(c.setReceiverValues(id, { barsswapped: 1 })).rejects.toMatchObject({ kind: 'device' })
    await c.setReceiverValues(id, { twobars: 1 })
    expect((await govee()).bars).toMatchObject({ segments: '8', leftflip: '1' })
    await expect(c.setReceiverValues(id, { barsegments: 31 })).rejects.toMatchObject({ kind: 'device' })
    await expect(c.setReceiverValues('wled:aabbcc000001', { twobars: 1 })).rejects.toMatchObject({ kind: 'device' })
  })

  it('moves corners and detects them like the firmware', async () => {
    await phone.client.setCameraPoint(2, 70, 30)
    expect((await phone.client.getParams()).camerapoint[1]).toEqual({ x: '70', y: '30' })
    expect(await phone.client.camDetect(true)).toMatchObject({ state: 1 })
  })

  it('sets layout, one colour and brightness of a lamp', async () => {
    const c = phone.client
    const wled = (await c.setReceiverValues('wled:aabbcc000001', { horizontal: 40, direction: 6 })).receivers.find((r) => r.id === 'wled:aabbcc000001')
    expect(wled.layout).toMatchObject({ horizontal: '40', vertical: '18', direction: '6', maxhorizontal: '120' })
    expect(wled).toMatchObject({ count: '100', tunes: '1' })
    // One colour: the layout is gone until the lamp shows parts again
    const lifx = () => c.getReceivers().then((d) => d.receivers.find((r) => r.id === 'lifx:d073d5000002'))
    expect(await lifx()).toMatchObject({ single: '1', count: '16' })
    expect((await lifx()).layout).toBeUndefined()
    await c.setReceiverValues('lifx:d073d5000002', { single: 0 })
    expect((await lifx()).layout).toMatchObject({ horizontal: '6', vertical: '3' })
    await c.setReceiverValues('lifx:d073d5000002', { single: 1 })
    expect((await lifx()).layout).toBeUndefined()
    // Ranges, and only what the lamp has
    await expect(c.setReceiverValues('wled:aabbcc000001', { horizontal: 121 })).rejects.toMatchObject({ kind: 'device' })
    await expect(c.setReceiverValues('wled:aabbcc000001', { direction: 9 })).rejects.toMatchObject({ kind: 'device' })
    await expect(c.setReceiverValues('wled:aabbcc000001', { brightness: 100 })).rejects.toMatchObject({ kind: 'device' })
    await expect(c.setReceiverValues('nanoleaf:s19abc', { horizontal: 4 })).rejects.toMatchObject({ kind: 'device' })
    await expect(c.setReceiverValues('lifx:d073d5000002', { horizontal: 4 })).rejects.toMatchObject({ kind: 'device' })
    await expect(c.setReceiverValues('wled:aabbcc000001', { single: 1 })).rejects.toMatchObject({ kind: 'device' })
    // An AmbiBack strip: 8 LEDs per side at least, brightness 5..255
    await expect(c.setReceiverValues('ambiback:246f28000089', { horizontal: 7 })).rejects.toMatchObject({ kind: 'device' })
    await expect(c.setReceiverValues('ambiback:246f28000089', { brightness: 4 })).rejects.toMatchObject({ kind: 'device' })
    // A bad value changes nothing, also of the other values of the call
    await expect(c.setReceiverValues('wled:aabbcc000001', { vertical: 20, direction: 0 })).rejects.toMatchObject({ kind: 'device' })
    expect((await c.getReceivers()).receivers.find((r) => r.id === 'wled:aabbcc000001').layout.vertical).toBe('18')
    // One colour goes first: switched off and laid out in one call
    const both = (await c.setReceiverValues('lifx:d073d5000002', { single: 0, horizontal: 7 })).receivers.find((r) => r.id === 'lifx:d073d5000002')
    expect(both).toMatchObject({ single: '0', layout: { horizontal: '7', vertical: '3', minhorizontal: '1' } })
    const bright = (await c.setReceiverValues('ambiback:246f28000089', { brightness: 200 })).receivers.find((r) => r.id === 'ambiback:246f28000089')
    expect(bright).toMatchObject({ brightness: '200', tunes: '1' })
    expect(bright).not.toHaveProperty('count')
  })


  it('lists lamps, switches and removes them', async () => {
    const c = phone.client
    const first = await c.getReceivers()
    expect(first.receivers.map((r) => r.kind)).toEqual(['wled', 'ambiback', 'hue', 'hue', 'lifx', 'nanoleaf', 'govee'])
    expect(first).toMatchObject({ search: { state: 0, found: [] }, add: { state: 0, message: '' } })
    const off = await c.setReceiver('wled:aabbcc000001', false)
    expect(off.receivers[0]).toMatchObject({ enabled: '0', state: 'off' })
    // A Hue bridge streams to one area: switching the second on switches the first off.
    const hue = (await c.setReceiver('hue:001788fffe000001/area-2', true)).receivers.filter((r) => r.kind === 'hue')
    expect(hue.map((r) => r.enabled)).toEqual(['0', '1'])
    const less = await c.deleteReceiver('ambiback:246f28000089')
    expect(less.receivers.map((r) => r.id)).not.toContain('ambiback:246f28000089')
    await expect(c.setReceiver('nope', true)).rejects.toMatchObject({ kind: 'device' })
    await expect(c.deleteReceiver('nope')).rejects.toMatchObject({ kind: 'device' })
  })

  it('searches and adds lamps through the states of the app', async () => {
    const c = phone.client
    expect((await c.searchReceivers()).search).toEqual({ state: 1, found: [] })
    expect((await c.getReceivers()).search.state).toBe(1)
    const done = await c.getReceivers()
    expect(done.search.state).toBe(2)
    expect(done.search.found.map((f) => f.key)).toEqual(['lifx|d073d5000001', 'hue|001788fffe000002', 'nanoleaf|10.0.2.4'])

    expect((await c.addReceiver({ key: 'lifx|d073d5000001' })).add).toEqual({ state: 1, message: '' })
    await c.getReceivers()
    const added = await c.getReceivers()
    expect(added.add.state).toBe(2)
    expect(added.receivers.find((r) => r.id === 'lifx:d073d5000001')).toMatchObject({ kind: 'lifx', enabled: '1', state: 'streaming' })
    expect(added.search.found.map((f) => f.key)).not.toContain('lifx|d073d5000001')

    // A Hue bridge waits for its button, then brings all its areas, the first one on.
    expect((await c.addReceiver({ key: 'hue|001788fffe000002' })).add).toEqual({ state: 4, message: 'button_hue' })
    await c.getReceivers()
    const areas = (await c.getReceivers()).receivers.filter((r) => r.id.startsWith('hue:001788fffe000002/'))
    expect(areas.map((r) => r.enabled)).toEqual(['1', '0'])

    // By address: nothing answers at .99; bad values are an error text.
    expect((await c.addReceiver({ kind: 'wled', ip: '10.0.0.99' })).add.state).toBe(1)
    await c.getReceivers()
    expect((await c.getReceivers()).add).toEqual({ state: 3, message: 'not_found' })
    await expect(c.addReceiver({ kind: 'hue', ip: '10.0.0.5' })).rejects.toMatchObject({ kind: 'device' })
    await expect(c.addReceiver({ kind: 'wled', ip: 'wled.local' })).rejects.toMatchObject({ kind: 'device' })
    await expect(c.addReceiver({ key: 'lifx|unknown' })).rejects.toMatchObject({ kind: 'device' })
  })

  it('with a device key answers only parameters and status without it', async () => {
    const none = locked.client
    const p = await none.getParams()
    expect(p.claimed).toBe('1')
    expect(deriveCaps(p).keyOnAll).toBe(true)
    expect((await none.getStatus()).modestatus).toBe('Cam')
    for (const call of [() => none.getReceivers(), () => none.searchReceivers(), () => none.setMode(0), () => none.setParam('setbrightness', 100), () => none.setPreset('setbrightnesspreset', 1), () => none.setCameraPoint(1, 5, 5), () => none.camDetect(false), () => none.discover()]) {
      await expect(call()).rejects.toMatchObject({ kind: 'claimed' })
    }
    expect((await fetch(none.camUrl(1))).status).toBe(403)
    expect(await none.checkKey('nope')).toBe(false)
    expect(await none.checkKey('test1234')).toBe(true)
    await expect(withKey('nope').getReceivers()).rejects.toMatchObject({ kind: 'claimed' })
  })

  it('with the right key on every request works like the phone without one', async () => {
    const c = withKey('test1234')
    locked.mock.log.length = 0
    const lamps = (await c.getReceivers()).receivers
    expect(lamps.length).toBe(7)
    // Plays an older app: no layout, one colour or brightness per lamp
    for (const r of lamps) for (const k of ['layout', 'single', 'twobars', 'bars', 'brightness', 'count', 'tunes']) expect(r, `${r.id} ${k}`).not.toHaveProperty(k)
    await c.setMode(0)
    await c.setParam('setphonesmoothing', 10)
    expect(await c.camDetect(false)).toMatchObject({ state: 0 })
    expect((await fetch(c.camUrl(1))).status).toBe(200)
    expect(locked.mock.log.length).toBe(5)
    for (const line of locked.mock.log) expect(line, line).toMatch(/[?&]claimkey=test1234$/)
    expect(await phone.client.checkKey('anything')).toBe(true) // no key set: every key is right
  })
})

describe('Govee lights of a controller', () => {
  const read = async (c) => readGovee(await c.getGovee())

  it('has the page only with firmware that supports Govee', async () => {
    expect(deriveCaps(await led.client.getParams())).toMatchObject({ hue: true, govee: false, lights: false })
    const { client } = await start('govee')
    expect(deriveCaps(await client.getParams())).toMatchObject({ hue: true, govee: true, lights: true })
  })

  it('searches, adds, changes and removes a light', async () => {
    const { client } = await start('govee')
    expect(goveeBusy(readGovee(await client.searchGovee()))).toBe(true)
    let g = await read(client)
    if (goveeBusy(g)) g = await read(client)
    expect(g.found.map((f) => [f.sku, f.slot])).toEqual([['H619A', 0], ['H60A1', -1], ['H6056', -1]])
    g = readGovee(await client.addGovee('192.168.1.72'))
    expect(g.lights[1]).toMatchObject({ slot: 1, sku: 'H60A1', enabled: true, mode: 0 })
    g = readGovee(await client.setGovee(1, { mode: 1, brightness: 40, name: 'Decke & Co' }))
    expect(g.lights[1]).toMatchObject({ mode: 1, brightness: 40, name: 'Decke & Co' })
    await expect(client.setGovee(1, { top: 0, right: 0, bottom: 0, left: 0 })).rejects.toMatchObject({ kind: 'device', message: 'ERROR, invalid value' })
    g = readGovee(await client.deleteGovee(1))
    expect(g.lights).toHaveLength(1)
  })

  it('adds two bars as left and right and shows the test light', async () => {
    const { client } = await start('govee')
    await client.searchGovee()
    await read(client)
    let g = readGovee(await client.addGovee('192.168.1.73'))
    expect(g.lights[1]).toMatchObject({ sku: 'H6056', mode: 2, bars: { barsegments: 6, barsswapped: 0 } })
    g = readGovee(await client.setGovee(1, { barsswapped: 1, barsegments: 7 }))
    expect(g.lights[1].bars).toMatchObject({ barsegments: 7, barsswapped: 1 })
    expect((await client.testGovee(1)).lights[1].test).toBeGreaterThan(10)
    await expect(client.testGovee(0)).rejects.toMatchObject({ kind: 'device', message: 'ERROR, only for two bars' })
  })

  it('needs the device key for everything but reading and settings', async () => {
    const mock = createMock({ ...PROFILES.govee, claimKey: 'test-key' })
    await new Promise((r) => mock.server.listen(0, '127.0.0.1', r))
    servers.push(mock.server)
    const baseUrl = `http://127.0.0.1:${mock.server.address().port}`
    const without = createDeviceClient({ baseUrl, pageProtocol: 'http:' })
    await without.getGovee()
    await without.setGovee(0, { brightness: 50 })
    for (const c of [() => without.searchGovee(), () => without.addGovee('192.168.1.72'), () => without.deleteGovee(0), () => without.setGoveeKey(''), () => without.askGoveeCloud()]) {
      await expect(c()).rejects.toMatchObject({ kind: 'claimed' })
    }
    const withKey = createDeviceClient({ baseUrl, pageProtocol: 'http:', getClaimKey: () => 'test-key' })
    await withKey.searchGovee()
    expect(mock.log.filter((l) => /setgoveelight|getgoveelights/.test(l)).some((l) => l.includes('claimkey'))).toBe(false)
  })
})
