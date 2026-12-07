// Reads an MJPEG video (multipart/x-mixed-replace) as it arrives: each part
// has a head with its Content-Length, then that many bytes. The phone sends
// it that way; parts without a length are not supported.

const MAX_HEAD = 4096
const latin1 = (bytes) => String.fromCharCode.apply(null, bytes)

function headEnd(buf) {
  for (let i = 0; i + 3 < buf.length && i < MAX_HEAD; i++) {
    if (buf[i] === 13 && buf[i + 1] === 10 && buf[i + 2] === 13 && buf[i + 3] === 10) return i
  }
  return -1
}

/**
 * Returns push(chunk): call it with each Uint8Array of the response body.
 * onFrame(bytes, type) is called for every complete picture. push throws on
 * data that is not such a video.
 */
export function createMjpegReader(onFrame) {
  let buf = new Uint8Array(0)
  return function push(chunk) {
    const next = new Uint8Array(buf.length + chunk.length)
    next.set(buf)
    next.set(chunk, buf.length)
    buf = next
    for (;;) {
      const end = headEnd(buf)
      if (end < 0) {
        if (buf.length > MAX_HEAD) throw new Error('not an MJPEG video')
        return
      }
      const head = latin1(buf.subarray(0, end))
      const len = /content-length:\s*(\d+)/i.exec(head)
      if (!len) throw new Error('MJPEG part without length')
      const size = Number(len[1])
      const start = end + 4
      if (buf.length < start + size) return
      const type = /content-type:\s*([^\r\n;]+)/i.exec(head)
      onFrame(buf.slice(start, start + size), type ? type[1].trim() : 'image/jpeg')
      buf = buf.slice(start + size)
    }
  }
}
