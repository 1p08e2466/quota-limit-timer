// Evaluates the shipped desktop/plugin.js with a stub SDK, so tests exercise the real file.
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../desktop/plugin.js', import.meta.url), 'utf8')
const imported = [...source.matchAll(/^import \{([^}]*)\}/gm)].flatMap(m => m[1].split(',').map(x => x.trim().split(' as ').at(-1)))
const body = source.replace(/^import .*$/gm, '').replace(/^export default /m, 'const plugin = ')
const declared = [...body.matchAll(/^(?:async )?(?:function|const|let) ([A-Za-z]\w*)/gm)].map(m => m[1])

export const h = (tag, props, ...children) => typeof tag === 'function' ? tag({ ...props, children }) : { tag, props: props || {}, children: children.flat(Infinity) }
export const nodes = x => x?.tag ? [x, ...x.children.flatMap(nodes)] : []
export const text = x => x?.tag ? x.tag === 'style' ? '' : x.children.map(text).join(' ') : typeof x === 'string' ? x : ''

export function load(locale = 'en', sdk = {}) {
  const pass = tag => ({ children, ...props }) => ({ tag, props, children: [children].flat(Infinity) })
  const env = { useState: x => [typeof x === 'function' ? x() : x, () => {}], useEffect() {}, useRef: current => ({ current }), useValue: a => a, useQuery: () => ({}),
    usePluginI18n: () => ({}), Button: pass('button'), Popover: pass('popover'), PopoverTrigger: pass('trigger'), PopoverContent: pass('content'),
    // Like the real one it returns its only child; `tip` records the label.
    Tip: ({ label, children }) => { const [node] = [children].flat(); node.props.tip = label; return node }, host: { state: {} }, ...sdk, h }
  const names = [...new Set([...imported, 'h'])]
  const api = Function(...names, `${body}\nreturn { ${declared.join(',')}, speak: f => { t = f } }`)(...names.map(n => env[n]))
  api.speak((key, ...args) => { const v = api.bundles[locale][key]; if (v === undefined) throw new Error('missing string ' + key); return typeof v === 'function' ? v(...args) : v })
  return api
}
