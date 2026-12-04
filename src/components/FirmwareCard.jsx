import { useEffect, useState } from 'react'
import { useDevice, usePrefs } from '../state/context.js'
import {
  CATALOG_SINCE, DEFAULT_CATALOG, catalogOf, compareVersions, firmwareOptions, fmt, noteBlocks, releasesFor, updateFileUrl,
} from '../lib/firmware.js'
import Dialog from './Dialog.jsx'

const POLL_MS = 1000
const LIMIT_MS = 5 * 60 * 1000
const CATALOG_TIMEOUT_MS = 8000

async function loadCatalog(root) {
  const res = await fetch(`${root}releases.json`, { cache: 'no-cache', signal: AbortSignal.timeout(CATALOG_TIMEOUT_MS) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

function Inline({ parts }) {
  return parts.map((p, i) => {
    if (p.href) return <a key={i} href={p.href} target="_blank" rel="noreferrer">{p.text}</a>
    if (p.bold) return <strong key={i}>{p.text}</strong>
    return <span key={i}>{p.text}</span>
  })
}

/** Release notes of one version (GitHub Markdown, headings and lists). */
function Notes({ text }) {
  const blocks = noteBlocks(text)
  const out = []
  let items = []
  const flush = () => {
    if (items.length) out.push(<ul key={`l${out.length}`}>{items}</ul>)
    items = []
  }
  blocks.forEach((b, i) => {
    if (b.type === 'li') {
      items.push(<li key={i}><Inline parts={b.parts} /></li>)
      return
    }
    flush()
    out.push(b.type === 'h' ? <h3 key={i}><Inline parts={b.parts} /></h3> : <p key={i}><Inline parts={b.parts} /></p>)
  })
  flush()
  return out
}

const showDate = (d) => {
  const x = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T00:00:00`) : null
  return x && !Number.isNaN(x.getTime()) ? x.toLocaleDateString() : d
}

/**
 * Firmware: installed and newest version, every published version with its release notes,
 * update or go back with confirmation and progress. The versions come from the catalog on
 * GitHub Pages; firmware that still asks the old update server can only download the file.
 */
export default function FirmwareCard() {
  const { params, api } = useDevice()
  const { t, advanced } = usePrefs()
  const [source, setSource] = useState(null) // { kind: 'catalog', root, device, own, versions } | { kind: 'legacy', index }
  const [check, setCheck] = useState('idle') // idle | checking | done | error | unsupported
  const [pick, setPick] = useState('')
  const [ask, setAsk] = useState(false)
  const [notes, setNotes] = useState(null)
  const [run, setRun] = useState(null) // { state: 'running' | 'done' | 'error', message }
  const installed = params && params.deviceversion
  const baseUrl = params && params.firmwarebaseurl
  const hasServer = !!baseUrl

  const doCheck = async () => {
    const c = api.client()
    if (!c) return
    setCheck('checking')
    const own = catalogOf(baseUrl)
    if (own) {
      // The device's own server first: it can install from there. The public catalog after
      // it, for firmware that still asks the old server: download only.
      const roots = own.root === DEFAULT_CATALOG ? [own.root] : [own.root, DEFAULT_CATALOG]
      for (const root of roots) {
        try {
          const versions = releasesFor(await loadCatalog(root), own.device)
          if (!versions.length) continue
          setSource({ kind: 'catalog', root, device: own.device, own: root === own.root, versions })
          setPick(versions[0].version)
          setCheck('done')
          return
        } catch {
          // not reachable, blocked or no catalog: try the next source
        }
      }
    }
    try {
      const idx = await c.firmwareIndex()
      if (idx && idx.error) throw new Error(idx.error)
      setSource({ kind: 'legacy', index: idx })
      setPick(fmt(idx))
      setCheck('done')
    } catch (err) {
      setCheck(err.kind === 'http' && /404/.test(err.message) ? 'unsupported' : 'error')
    }
  }

  useEffect(() => {
    if (hasServer) doCheck()
  }, [hasServer, installed]) // eslint-disable-line react-hooks/exhaustive-deps

  const catalog = source && source.kind === 'catalog' ? source : null
  const index = source && source.kind === 'legacy' ? source.index : null
  const options = catalog
    ? catalog.versions.map((v, i) => ({ version: v.version, kind: i === 0 ? 'latest' : 'old' }))
    : firmwareOptions(index, advanced)
  const latest = catalog ? catalog.versions[0].version : index ? fmt(index) : null
  const newer = latest && compareVersions(latest, installed) > 0
  // Development builds can be newer than anything the update server offers.
  const ahead = latest && installed && compareVersions(installed, latest) > 0
  const force = index && Number(index.forceupdate) === 1
  const chosen = options.find((o) => o.version === pick)
  const direction = chosen ? compareVersions(chosen.version, installed) : 0 // 1 update, 0 same, -1 older
  const allowed = chosen && (catalog || force || direction >= 0 || (index && Number(index.allowdowngrade) === 1))
  const canInstall = !catalog || catalog.own
  const showAction = catalog ? !!chosen : (newer || force || advanced) && chosen
  // Versions before CATALOG_SINCE look for updates on the old server again.
  const leavesCatalog = catalog && catalog.own && chosen && compareVersions(chosen.version, CATALOG_SINCE) < 0

  const start = async () => {
    setAsk(false)
    const c = api.client()
    if (!c) return
    setRun({ state: 'running', message: '' })
    try {
      const r = await c.autoUpdate(pick)
      if (!r || Number(r.status) !== 1) throw new Error((r && r.error) || t('fw.failed'))
    } catch (err) {
      setRun({ state: 'error', message: err.kind === 'claimed' ? t('fw.keyNeeded') : err.message })
      return
    }
    const began = Date.now()
    const poll = async () => {
      try {
        const s = await c.updateStatus()
        if (s && Number(s.status) === 0) {
          if (s.error) setRun({ state: 'error', message: s.error })
          else setRun({ state: 'done', message: Number(s.reboot) === 1 ? t('fw.rebooting') : t('fw.done') })
          return
        }
      } catch {
        // the device may be busy or already restarting
      }
      if (Date.now() - began > LIMIT_MS) {
        setRun({ state: 'error', message: t('fw.timeout') })
        return
      }
      setTimeout(poll, POLL_MS)
    }
    setTimeout(poll, POLL_MS)
  }

  const client = api.client()

  return (
    <section className="card" aria-labelledby="fw-h" data-param="firmware">
      <h2 id="fw-h">{t('fw.title')}</h2>
      <dl className="facts">
        <div><dt>{t('fw.installed')}</dt><dd>{installed || t('unknown')}</dd></div>
        {latest && <div><dt>{t('fw.latest')}</dt><dd>{latest}</dd></div>}
      </dl>
      <div role="status" aria-live="polite">
        {!hasServer && <p className="hint">{t('fw.noServer')}</p>}
        {check === 'checking' && <p className="hint">{t('fw.checking')}</p>}
        {check === 'unsupported' && <p className="hint">{t('fw.tooOld')}</p>}
        {check === 'error' && <p className="note-error">{t('fw.checkFailed')}</p>}
        {check === 'done' && !newer && !force && <p className="note-ok">{ahead ? t('fw.ahead', { v: latest }) : t('fw.upToDate')}</p>}
        {catalog && !catalog.own && <p className="hint">{t('fw.downloadOnly')}</p>}
        {run && run.state === 'running' && <p className="hint">{t('fw.running')}</p>}
        {run && run.state === 'done' && <p className="note-ok">{run.message}</p>}
        {run && run.state === 'error' && <p className="note-error">{run.message}</p>}
      </div>

      {catalog && (
        <fieldset className="choice">
          <legend>{t('fw.versions')}</legend>
          <ul className="fw-list">
            {catalog.versions.map((v, i) => (
              <li key={v.version} className={pick === v.version ? 'is-on' : ''}>
                <label className="fw-pick">
                  <input type="radio" name="fw-version" value={v.version} checked={pick === v.version} onChange={() => setPick(v.version)} />
                  <span>
                    <span className="fw-ver">{v.version}</span>
                    {i === 0 && <span className="fw-badge">{t('fw.badge.latest')}</span>}
                    {installed && compareVersions(v.version, installed) === 0 && <span className="fw-badge">{t('fw.badge.installed')}</span>}
                    {v.date && <span className="chip-sub">{showDate(v.date)}</span>}
                  </span>
                </label>
                {(v.notes || v.url) && (
                  <button type="button" className="btn btn-plain" onClick={() => setNotes(v)} aria-label={t('fw.notesFor', { v: v.version })}>
                    {t('fw.notes')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      {!catalog && advanced && options.length > 1 && (
        <div className="field">
          <label htmlFor="fw-pick">{t('fw.version')}</label>
          <select id="fw-pick" value={pick} onChange={(e) => setPick(e.target.value)}>
            {options.map((o) => <option key={`${o.kind}${o.version}`} value={o.version}>{t(`fw.kind.${o.kind}`, { v: o.version })}</option>)}
          </select>
        </div>
      )}

      {leavesCatalog && <p className="hint">{t('fw.leavesCatalog', { v: CATALOG_SINCE })}</p>}

      <div className="row">
        {hasServer && (
          <button type="button" className="btn" onClick={doCheck} disabled={check === 'checking'}>{t('fw.check')}</button>
        )}
        {showAction && canInstall && (
          <button type="button" className={direction > 0 ? 'btn btn-primary' : 'btn'} onClick={() => setAsk(true)} disabled={!allowed || (run && run.state === 'running')}>
            {t(direction > 0 ? 'fw.update' : direction < 0 ? 'fw.downgrade' : 'fw.reinstall', { v: pick })}
          </button>
        )}
        {showAction && !canInstall && (
          <a className="btn btn-primary" href={updateFileUrl(catalog.root, catalog.device, pick)} download={`ambiback-${catalog.device}-${pick}.bin`}>
            {t('fw.download', { v: pick })}
          </a>
        )}
        {(advanced || !canInstall) && client && (
          <a className="btn btn-plain" href={client.updatePageUrl()} target="_blank" rel="noreferrer">{t('fw.manual')}</a>
        )}
      </div>

      {ask && (
        <Dialog title={t('fw.confirm.title')} confirmLabel={t('fw.confirm.ok')} cancelLabel={t('pulse.cancel')} onCancel={() => setAsk(false)} onConfirm={start}>
          <p>{t('fw.confirm.text', { from: installed || '?', to: pick })}</p>
        </Dialog>
      )}

      {notes && (
        <Dialog className="fw-notes" title={t('fw.notesTitle', { v: notes.version })} cancelLabel={t('fw.close')} onCancel={() => setNotes(null)}>
          {notes.date && <p className="hint">{showDate(notes.date)}</p>}
          {notes.notes ? <Notes text={notes.notes} /> : <p className="hint">{t('fw.noNotes')}</p>}
          {notes.url && <p><a href={notes.url} target="_blank" rel="noreferrer">{t('fw.onGithub')}</a></p>}
        </Dialog>
      )}
    </section>
  )
}
