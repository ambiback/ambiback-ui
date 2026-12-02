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
