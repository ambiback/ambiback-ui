// The API layer against the mock device over real HTTP.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createMock, PROFILES } from '../dev/mock-device.mjs'
import { createDeviceClient } from '../src/next/api/device.js'
import { deriveCaps } from '../src/next/state/caps.js'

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
