const TRIES = 4
const WAIT_MS = 1100

/**
 * Fetches one camera picture (/cam.jpg) as a blob. A controller gives out one
 * picture per second and answers 503 in between, so two pictures on a page
 * (corners and preview) wait for each other here.
 */
export async function fetchCamStill(url, { signal, fetchImpl = fetch, wait = WAIT_MS } = {}) {
  for (let i = 1; ; i++) {
    const r = await fetchImpl(url, { signal, cache: 'no-store' })
    if (r.ok) return r.blob()
    if (r.status !== 503 || i >= TRIES) {
      const err = new Error(`HTTP ${r.status}`)
      err.status = r.status
      throw err
    }
    await new Promise((done) => setTimeout(done, wait))
    if (signal && signal.aborted) throw new Error('aborted')
  }
}
