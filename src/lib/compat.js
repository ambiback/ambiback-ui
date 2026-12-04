// Things that depend on where the UI runs: inside the AmbiBack Manager, or in an old WebView.

/** True when the AmbiBack Manager shows the UI in its own screen (?embed=1): no header of our own. */
export function isEmbedded(search = typeof window !== 'undefined' ? window.location.search : '') {
  const v = new URLSearchParams(search).get('embed')
  return v !== null && v !== '0'
}

/** True when flex boxes know `gap` (Chrome 84, Safari 14.1). There is no CSS test for it. */
export function hasFlexGap(doc = document) {
  if (!doc.body) return true
  const box = doc.createElement('div')
  box.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden'
  box.appendChild(doc.createElement('div'))
  box.appendChild(doc.createElement('div'))
  doc.body.appendChild(box)
  const ok = box.scrollHeight === 1
  doc.body.removeChild(box)
  return ok
}

/** Marks the page for the fallbacks in styles.css. Called once before the first render. */
export function markOldBrowser(doc = document) {
  if (!hasFlexGap(doc)) doc.documentElement.classList.add('no-flexgap')
}
