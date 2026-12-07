import { describe, expect, it } from 'vitest'
import { createMjpegReader } from './mjpeg.js'

const enc = (s) => new Uint8Array([...s].map((c) => c.charCodeAt(0)))
const part = (bytes, type = 'image/jpeg') =>
  new Uint8Array([...enc(`--frame\r\nContent-Type: ${type}\r\nContent-Length: ${bytes.length}\r\n\r\n`), ...bytes, ...enc('\r\n')])

describe('createMjpegReader', () => {
  it('gives each picture once it is complete, also when split across chunks', () => {
    const frames = []
    const push = createMjpegReader((b, t) => frames.push([Array.from(b), t]))
    const all = new Uint8Array([...part([1, 2, 3]), ...part([4, 5], 'image/svg+xml')])
    for (let i = 0; i < all.length; i += 7) push(all.subarray(i, i + 7))
    expect(frames).toEqual([[[1, 2, 3], 'image/jpeg'], [[4, 5], 'image/svg+xml']])
  })

  it('handles several pictures in one chunk', () => {
    const frames = []
    const push = createMjpegReader((b) => frames.push(b.length))
    push(new Uint8Array([...part([1]), ...part([2, 2]), ...part([3, 3, 3])]))
    expect(frames).toEqual([1, 2, 3])
  })

  it('refuses data that is no such video', () => {
    const push = createMjpegReader(() => {})
    expect(() => push(enc('--frame\r\nContent-Type: image/jpeg\r\n\r\nxx'))).toThrow()
    const other = createMjpegReader(() => {})
    expect(() => other(new Uint8Array(5000))).toThrow()
  })
})
