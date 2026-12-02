/**
 * Calls fn at most every `ms` while values keep coming (first call at once,
 * the newest pending value at the end). flush() sends the pending value now,
 * e.g. when a slider is released.
 */
export function createThrottle(fn, ms = 150, now = () => Date.now()) {
  let last = -Infinity
  let timer = null
  let pending = null
  let hasPending = false

  function fire() {
    timer = null
    if (!hasPending) return
    hasPending = false
    last = now()
    fn(pending)
  }

  return {
    push(value) {
      pending = value
      hasPending = true
      const wait = ms - (now() - last)
      if (wait <= 0 && !timer) fire()
      else if (!timer) timer = setTimeout(fire, Math.max(0, wait))
    },
    flush() {
      if (timer) clearTimeout(timer)
      fire()
    },
    cancel() {
      if (timer) clearTimeout(timer)
      timer = null
      hasPending = false
    },
  }
}
