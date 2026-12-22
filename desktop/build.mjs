#!/usr/bin/env node
// Hermes Desktop loads one plain ES module, so src/NN-*.js are joined in name order.
//   node desktop/build.mjs           write desktop/plugin.js
//   node desktop/build.mjs --check   fail when plugin.js is out of date
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const src = new URL('./src/', import.meta.url), out = new URL('./plugin.js', import.meta.url)
export const assemble = () => readdirSync(src).filter(name => /^\d\d-[a-z-]+\.js$/.test(name)).sort()
  .map(name => readFileSync(new URL(name, src), 'utf8').trimEnd() + '\n').join('\n')

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv.includes('--check')) writeFileSync(out, assemble())
  else if (readFileSync(out, 'utf8') !== assemble()) {
    console.error('desktop/plugin.js is out of date; run node desktop/build.mjs')
    process.exit(1)
  }
}
