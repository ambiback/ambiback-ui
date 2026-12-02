// Fails when the new UI's JS and CSS are larger than the budget (gzip).
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const BUDGET_KB = 130
const dir = path.resolve(process.argv[2] || 'dist/next/assets')

if (!fs.existsSync(dir)) {
  console.error(`No build output in ${dir}. Run npm run build first.`)
  process.exit(1)
}

let total = 0
for (const name of fs.readdirSync(dir)) {
  if (!/\.(js|css)$/.test(name)) continue
  const gz = zlib.gzipSync(fs.readFileSync(path.join(dir, name)), { level: 9 }).length
  total += gz
  console.log(`${name}: ${(gz / 1024).toFixed(1)} KB gzip`)
}
const kb = total / 1024
console.log(`Total: ${kb.toFixed(1)} KB gzip (budget ${BUDGET_KB} KB)`)
if (kb > BUDGET_KB) {
  console.error('Over budget.')
  process.exit(1)
}
