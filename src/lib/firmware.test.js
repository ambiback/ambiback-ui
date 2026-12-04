import { describe, expect, it } from 'vitest'
import { DEFAULT_CATALOG, catalogOf, noteBlocks, noteInline, releasesFor, updateFileUrl } from './firmware.js'

describe('firmware catalog', () => {
  it('splits the firmware base address into catalog and device', () => {
    expect(catalogOf('https://ambiback.github.io/ambiback-ui/firmware/esp32/ttgo')).toEqual({ root: DEFAULT_CATALOG, device: 'ttgo' })
    expect(catalogOf('http://firmware.ambiback.com/firmware/esp32/m5cams3/')).toEqual({ root: 'http://firmware.ambiback.com/firmware/', device: 'm5cams3' })
    expect(catalogOf('https://firmware.example.invalid/')).toBe(null)
    expect(catalogOf('')).toBe(null)
  })

  it('lists the versions of one device, newest first', () => {
    const cat = { releases: [
      { version: '0.5.231', devices: ['ttgo'], notes: 'a', date: '2026-11-25' },
      { version: '0.5.240', devices: ['ttgo', 'naked'] },
      { version: '0.5.235', devices: ['m5cams3'] },
      { version: 'nightly', devices: ['ttgo'] },
    ] }
    expect(releasesFor(cat, 'ttgo').map((r) => r.version)).toEqual(['0.5.240', '0.5.231'])
    expect(releasesFor(cat, 'ttgo')[1]).toEqual({ version: '0.5.231', date: '2026-11-25', notes: 'a', url: '' })
    expect(releasesFor(null, 'ttgo')).toEqual([])
    expect(updateFileUrl(DEFAULT_CATALOG, 'ttgo', '0.5.240')).toBe('https://ambiback.github.io/ambiback-ui/firmware/esp32/ttgo/0.5.240/update.bin')
  })

  it('turns GitHub release notes into headings, items and links', () => {
    const md = "## What's Changed\r\n* fix(wifi): reconnect by @alorbach in https://github.com/ambiback/ambiback-firmware/pull/31\n\n**Full Changelog**: https://github.com/a/b/compare/v1...v2"
    const blocks = noteBlocks(md)
    expect(blocks.map((b) => b.type)).toEqual(['h', 'li', 'p'])
    expect(blocks[1].parts.at(-1)).toEqual({ text: '#31', href: 'https://github.com/ambiback/ambiback-firmware/pull/31' })
    expect(blocks[2].parts[0]).toEqual({ text: 'Full Changelog', bold: true })
  })

  it('keeps only https links', () => {
    expect(noteInline('[x](javascript:alert(1)) and [y](https://a.example/)')).toEqual([
      { text: '[x](javascript:alert(1)) and ' }, { text: 'y', href: 'https://a.example/' },
    ])
    expect(noteInline('see https://a.example/x.')).toEqual([{ text: 'see ' }, { text: 'https://a.example/x', href: 'https://a.example/x' }, { text: '.' }])
  })
})
