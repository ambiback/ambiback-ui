// Renders public/icon.svg to the PNG icons for the home screen.
// Run once after changing the SVG: node scripts/make-icons.mjs
import fs from 'node:fs'
import { chromium } from '@playwright/test'

const svg = fs.readFileSync('public/icon.svg', 'utf8')
const browser = await chromium.launch()
const page = await browser.newPage()

async function render(file, size, padding = 0) {
  const inner = size - padding * 2
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(`<html><body style="margin:0;background:${padding ? '#0e1014' : 'transparent'}">
    <div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center">
      <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div>
    </div></body></html>`)
  await page.screenshot({ path: `public/${file}`, omitBackground: padding === 0 })
}

await render('icon-192.png', 192)
await render('icon-512.png', 512)
// Maskable: the TV stays inside the safe zone (80 %), the dark background fills the rest.
await render('icon-maskable-512.png', 512, 51)
await render('apple-touch-icon.png', 180)
await browser.close()
console.log('icons written')
