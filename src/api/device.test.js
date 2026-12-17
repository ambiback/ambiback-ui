import { describe, expect, it, vi } from 'vitest'
import { cleanErrorText, createDeviceClient, isErrorText, normalizeBaseUrl } from './device.js'

function fakeFetch(handler) {
  const calls = []
  const fn = vi.fn(async (url, opts) => {
    calls.push(url)
    const out = await handler(url, opts)
    if (out instanceof Error) throw out
    const { status = 200, body = '' } = typeof out === 'string' ? { body: out } : out
    return {
      ok: status >= 200 && status < 300,
      status,
      text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
      json: async () => (typeof body === 'string' ? JSON.parse(body) : body),
    }
  })
  fn.calls = calls
  return fn
}

describe('error texts', () => {
  it('treats ERROR and invalid value as errors', () => {
    expect(isErrorText('/setparam: ERROR, invalid value')).toBe(true)
    expect(isErrorText('setframelength invalid value')).toBe(true)
    expect(isErrorText('console.log("ERROR, unknown request URL setx");')).toBe(true)
    expect(isErrorText('/setparam: Successfully set new value 5')).toBe(false)
    expect(isErrorText('/setcolormode: Switched to MODE2')).toBe(false)
  })

  it('cleans error texts for display', () => {
    expect(cleanErrorText('/setparam: ERROR, invalid value')).toBe('ERROR, invalid value')
    expect(cleanErrorText('console.log("ERROR, unknown request URL setx");')).toBe('ERROR, unknown request URL setx')
  })
})

describe('normalizeBaseUrl', () => {
  it('adds http and strips slashes', () => {
    expect(normalizeBaseUrl('192.168.1.5/')).toBe('http://192.168.1.5')
    expect(normalizeBaseUrl(' https://x.local ')).toBe('https://x.local')
    expect(normalizeBaseUrl('')).toBe('')
  })
})

describe('createDeviceClient', () => {
  it('rejects ERROR answers with status 200', async () => {
    const c = createDeviceClient({ baseUrl: 'http://d', fetch: fakeFetch(() => '/setparam: ERROR, invalid value') })
    await expect(c.setParam('setbrightness', 999)).rejects.toMatchObject({ kind: 'device', message: 'ERROR, invalid value' })
  })

  it('reports HTTP errors', async () => {
    const c = createDeviceClient({ baseUrl: 'http://d', fetch: fakeFetch(() => ({ status: 404, body: 'nf' })) })
    await expect(c.getParams()).rejects.toMatchObject({ kind: 'http' })
  })

  it('reports mixed content blocks on https pages', async () => {
    const c = createDeviceClient({ baseUrl: 'http://d', pageProtocol: 'https:', fetch: fakeFetch(() => new TypeError('Failed to fetch')) })
    await expect(c.getParams()).rejects.toMatchObject({ kind: 'blocked' })
  })

  it('times out', async () => {
    vi.useFakeTimers()
    const c = createDeviceClient({
      baseUrl: 'http://d',
      timeoutMs: 100,
      fetch: (url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))),
    })
    const p = c.getParams()
    const check = expect(p).rejects.toMatchObject({ kind: 'timeout' })
    await vi.advanceTimersByTimeAsync(150)
    await check
    vi.useRealTimers()
  })

  it('runs at most two requests at once', async () => {
    let running = 0
    let peak = 0
    const fetch = fakeFetch(async () => {
      running += 1
      peak = Math.max(peak, running)
      await new Promise((r) => setTimeout(r, 5))
      running -= 1
      return 'ok'
    })
    const c = createDeviceClient({ baseUrl: 'http://d', fetch })
    await Promise.all([1, 2, 3, 4, 5].map((i) => c.setParam(`setx${i}`, i)))
    expect(peak).toBe(2)
    expect(fetch).toHaveBeenCalledTimes(5)
  })

  it('merges queued writes to the same parameter and sends the newest value', async () => {
    let release
    const gate = new Promise((r) => { release = r })
    const fetch = fakeFetch(async (url) => {
      if (url.includes('setblock')) await gate
      return 'ok'
    })
    const c = createDeviceClient({ baseUrl: 'http://d', fetch, maxConcurrent: 1 })
    const block = c.setParam('setblock', 1)
    const a = c.setParam('setbrightness', 10)
    const b = c.setParam('setbrightness', 20)
    const d = c.setParam('setbrightness', 30)
    expect(a).toBe(b)
    expect(b).toBe(d)
    release()
    await Promise.all([block, a, b, d])
    const sent = fetch.calls.filter((u) => u.includes('setbrightness'))
    expect(sent).toEqual(['http://d/setparam?param=setbrightness&value=30'])
  })

  it('adds the device key only to protected parameters', async () => {
    const fetch = fakeFetch(() => 'ok')
    const c = createDeviceClient({ baseUrl: 'http://d', fetch, getClaimKey: () => 'k 1' })
    await c.setParam('setwififail', 1)
    await c.setParam('setbrightness', 1)
    expect(fetch.calls[0]).toBe('http://d/setparam?param=setwififail&value=1&claimkey=k%201')
    expect(fetch.calls[1]).toBe('http://d/setparam?param=setbrightness&value=1')
  })

  it('sends colours as FFRRGGBB and uses same origin without base', async () => {
    const fetch = fakeFetch(() => 'ok')
    const c = createDeviceClient({ baseUrl: '', fetch })
    await c.setColor('#ff8800')
    expect(fetch.calls[0]).toBe('/setcolor?color=FFFF8800')
  })
})

describe('phone with a device key', () => {
  const answers = (url) => {
    if (/getparamatersasjson|getstatusasjson|camdetect/.test(url)) return { body: { state: 0 } }
    if (/receiver/.test(url)) return { body: { receivers: [], search: { state: 0, found: [] }, add: { state: 0, message: '' } } }
    if (/discover/.test(url)) return { body: [] }
    return 'OK'
  }
  const calls = async (c) => {
    await c.getParams()
    await c.getStatus()
    await c.setParam('setbrightness', 128)
    await c.setParam('setphonesmoothing', 40)
    await c.setPreset('setbrightnesspreset', 999)
    await c.setMode(0)
    await c.setCameraPoint(1, 10, 20)
    await c.camDetect(true)
    await c.camDetect(false)
    await c.discover()
    await c.getReceivers()
    await c.searchReceivers()
    await c.setReceiver('wled:aabbcc000001', false)
    await c.deleteReceiver('wled:aabbcc000001')
    await c.addReceiver({ key: 'lifx|d073d5000001' })
    await c.addReceiver({ kind: 'wled', ip: '10.0.2.2' })
  }

  it('adds the key to every request, the camera picture included', async () => {
    const fetch = fakeFetch(answers)
    const c = createDeviceClient({ baseUrl: 'http://phone', fetch, getClaimKey: () => 'se cret&1', keyOnAll: () => true })
    await calls(c)
    expect(fetch.calls.length).toBe(16)
    for (const url of fetch.calls) expect(url, url).toMatch(/[?&]claimkey=se%20cret%261$/)
    for (const url of fetch.calls) expect(url.match(/claimkey=/g).length, url).toBe(1)
    expect(c.camUrl(5)).toBe('http://phone/cam.jpg?ts=5&claimkey=se%20cret%261')
    expect(fetch.calls[0]).toBe('http://phone/getparamatersasjson?claimkey=se%20cret%261')
  })

  it('sends no key while none is stored, and none at all to other devices', async () => {
    const noKey = fakeFetch(answers)
    await calls(createDeviceClient({ baseUrl: 'http://phone', fetch: noKey, keyOnAll: () => true }))
    expect(noKey.calls.filter((u) => /claimkey/.test(u))).toEqual([])

    const firmware = fakeFetch(answers)
    const c = createDeviceClient({ baseUrl: 'http://fw', fetch: firmware, getClaimKey: () => 'k' })
    await calls(c)
    expect(firmware.calls.filter((u) => /claimkey/.test(u))).toEqual([])
    expect(c.camUrl(5)).toBe('http://fw/cam.jpg?ts=5')
    // Protected parameters and actions keep the key, as before.
    await c.setParam('setwififail', 1)
    await c.reboot()
    expect(firmware.calls.slice(-2)).toEqual(['http://fw/setparam?param=setwififail&value=1&claimkey=k', 'http://fw/reboot?forreal=1&claimkey=k'])
  })

  it('follows the device: the key goes on every request once the phone reports a key', async () => {
    let claimed = false
    const fetch = fakeFetch(answers)
    const c = createDeviceClient({ baseUrl: 'http://phone', fetch, getClaimKey: () => 'k', keyOnAll: () => claimed })
    await c.getReceivers()
    claimed = true
    await c.getReceivers()
    expect(fetch.calls).toEqual(['http://phone/getreceivers', 'http://phone/getreceivers?claimkey=k'])
  })

  it('reports a refused request as claimed and tells the owner', async () => {
    const refused = { status: 403, body: { success: '0', status: 0, error: 'device_claimed', message: 'Device key required' } }
    const onClaimed = vi.fn()
    const c = createDeviceClient({ baseUrl: 'http://phone', fetch: fakeFetch(() => refused), getClaimKey: () => 'old', keyOnAll: () => true, onClaimed })
    await expect(c.getReceivers()).rejects.toMatchObject({ kind: 'claimed' })
    await expect(c.setMode(3)).rejects.toMatchObject({ kind: 'claimed' })
    expect(onClaimed).toHaveBeenCalledTimes(2)
  })

  it('checks a key with /checkkey without asking for it again', async () => {
    const onClaimed = vi.fn()
    const fetch = fakeFetch((url) => (/claimkey=right$/.test(url) ? { body: { success: '1' } } : { status: 403, body: { error: 'device_claimed', message: 'Device key required' } }))
    const c = createDeviceClient({ baseUrl: 'http://phone', fetch, getClaimKey: () => 'stored', keyOnAll: () => true, onClaimed })
    expect(await c.checkKey('right')).toBe(true)
    expect(await c.checkKey('wrong')).toBe(false)
    // The key under test is sent, not the stored one.
    expect(fetch.calls).toEqual(['http://phone/checkkey?claimkey=right', 'http://phone/checkkey?claimkey=wrong'])
    expect(onClaimed).not.toHaveBeenCalled()
    const down = createDeviceClient({ baseUrl: 'http://phone', fetch: fakeFetch(() => new Error('down')) })
    await expect(down.checkKey('x')).rejects.toMatchObject({ kind: 'network' })
  })
})

describe('lamps of a phone', () => {
  const list = { receivers: [{ id: 'wled:aabbcc000001', kind: 'wled', name: 'Fake WLED', ip: '10.0.2.2', enabled: '1', state: 'streaming' }], search: { state: 0, found: [] }, add: { state: 0, message: '' } }

  it('encodes ids and keys with : | and /', async () => {
    const fetch = fakeFetch(() => ({ body: list }))
    const c = createDeviceClient({ baseUrl: 'http://phone', fetch })
    expect(await c.getReceivers()).toEqual(list)
    await c.setReceiver('hue:001788fffe000001/area-1', true)
    await c.setReceiver('hue:001788fffe000001/area-1', false)
    await c.deleteReceiver('wled:aabbcc000001')
    await c.searchReceivers()
    await c.addReceiver({ key: 'lifx|d073d5000001' })
    await c.addReceiver({ kind: 'nanoleaf', ip: '10.0.2.4' })
    expect(fetch.calls).toEqual([
      'http://phone/getreceivers',
      'http://phone/setreceiver?id=hue%3A001788fffe000001%2Farea-1&enabled=1',
      'http://phone/setreceiver?id=hue%3A001788fffe000001%2Farea-1&enabled=0',
      'http://phone/deletereceiver?id=wled%3Aaabbcc000001',
      'http://phone/searchreceivers',
      'http://phone/addreceiver?key=lifx%7Cd073d5000001',
      'http://phone/addreceiver?kind=nanoleaf&ip=10.0.2.4',
    ])
  })

  it('writes the setup of a lamp, merging writes of the same fields', async () => {
    const fetch = fakeFetch(() => ({ body: list }))
    const c = createDeviceClient({ baseUrl: 'http://phone', fetch })
    const block = c.getReceivers()
    const busy = c.getReceivers()
    // Waiting: the newest horizontal wins, other fields go on their own
    const a = c.setReceiverValues('wled:aabbcc000001', { horizontal: 30 })
    const b = c.setReceiverValues('wled:aabbcc000001', { horizontal: 34 })
    const d = c.setReceiverValues('wled:aabbcc000001', { direction: 6 })
    await Promise.all([block, busy, a, b, d])
    expect(await a).toEqual(list)
    expect(fetch.calls.slice(2)).toEqual([
      'http://phone/setreceiver?id=wled%3Aaabbcc000001&horizontal=34',
      'http://phone/setreceiver?id=wled%3Aaabbcc000001&direction=6',
    ])
    const bad = createDeviceClient({ baseUrl: 'http://phone', fetch: fakeFetch(() => ({ body: '/setreceiver: ERROR, invalid value for horizontal' })) })
    await expect(bad.setReceiverValues('x', { horizontal: 999 })).rejects.toMatchObject({ kind: 'device' })
  })

  it('reads and sets the lamps of a Hue area', async () => {
    const fetch = fakeFetch(() => ({ body: { id: 'a', state: 2, lamps: [] } }))
    const c = createDeviceClient({ baseUrl: 'http://phone', fetch })
    const id = 'hue:001788fffe000001/area-1'
    await c.getLamps(id)
    await c.getLamps(id, true)
    await c.setLamp(id, 2, { zones: 24576, red: 120 })
    await c.setLampTiming(id, { minbrightness: 10, delay: 300 })
    await c.blinkLamp(id, 0)
    const enc = 'hue%3A001788fffe000001%2Farea-1'
    expect(fetch.calls).toEqual([
      `http://phone/getlamps?id=${enc}`,
      `http://phone/getlamps?id=${enc}&reload=1`,
      `http://phone/setlamp?id=${enc}&part=2&zones=24576&red=120`,
      `http://phone/setlamps?id=${enc}&minbrightness=10&delay=300`,
      `http://phone/blinklamp?id=${enc}&part=0`,
    ])
  })

  it('turns a text with ERROR into an error and keeps a list that only mentions one', async () => {
    const bad = createDeviceClient({ baseUrl: 'http://phone', fetch: fakeFetch(() => '/addreceiver: ERROR, invalid value') })
    await expect(bad.addReceiver({ kind: 'wled', ip: 'x' })).rejects.toMatchObject({ kind: 'device', message: 'ERROR, invalid value' })
    const named = { ...list, receivers: [{ ...list.receivers[0], name: 'ERROR lamp' }] }
    const ok = createDeviceClient({ baseUrl: 'http://phone', fetch: fakeFetch(() => ({ body: named })) })
    expect((await ok.getReceivers()).receivers[0].name).toBe('ERROR lamp')
    const junk = createDeviceClient({ baseUrl: 'http://phone', fetch: fakeFetch(() => '<html>') })
    await expect(junk.getReceivers()).rejects.toMatchObject({ kind: 'device' })
  })
})

describe('licence and device key of a phone', () => {
  it('encodes the licence key and the new device key, and sends the current key along', async () => {
    const fetch = fakeFetch((url) =>
      /setdevicekey/.test(url) ? { body: { success: '1', claimed: '1' } } : { body: { result: 'notakey', license: 'trial' } })
    const c = createDeviceClient({ baseUrl: 'http://phone', fetch, getClaimKey: () => 'old1', keyOnAll: () => true })
    expect((await c.setLicenseKey('AB CD\n+EF')).result).toBe('notakey')
    expect(fetch.calls[0]).toBe('http://phone/setlicensekey?key=AB%20CD%0A%2BEF&claimkey=old1')
    await c.setDeviceKey('New123')
    expect(fetch.calls[1]).toBe('http://phone/setdevicekey?newkey=New123&claimkey=old1')
  })

  it('treats a refused key as an error', async () => {
    const fetch = fakeFetch(() => '/setdevicekey: ERROR, invalid key')
    const c = createDeviceClient({ baseUrl: 'http://phone', fetch })
    await expect(c.setDeviceKey('a b')).rejects.toThrow(/invalid key/)
  })
})
