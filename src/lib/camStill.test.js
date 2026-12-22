import { describe, expect, it, vi } from 'vitest'
import { fetchCamStill } from './camStill.js'

const answer = (status) => ({ ok: status === 200, status, blob: async () => 'picture' })

describe('fetchCamStill', () => {
  it('asks again while the controller says it is too early', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(answer(503)).mockResolvedValueOnce(answer(200))
    await expect(fetchCamStill('/cam.jpg', { fetchImpl, wait: 0 })).resolves.toBe('picture')
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('gives up after a few tries', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(answer(503))
    await expect(fetchCamStill('/cam.jpg', { fetchImpl, wait: 0 })).rejects.toMatchObject({ status: 503 })
    expect(fetchImpl).toHaveBeenCalledTimes(4)
  })

  it('does not repeat other errors', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(answer(403))
    await expect(fetchCamStill('/cam.jpg', { fetchImpl, wait: 0 })).rejects.toMatchObject({ status: 403 })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('stops waiting when it is no longer wanted', async () => {
    const ctl = new AbortController()
    const fetchImpl = vi.fn(async () => { ctl.abort(); return answer(503) })
    await expect(fetchCamStill('/cam.jpg', { fetchImpl, wait: 0, signal: ctl.signal })).rejects.toThrow('aborted')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
})
