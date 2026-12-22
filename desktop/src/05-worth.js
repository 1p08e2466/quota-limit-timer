// What an allowance is worth: the balance it lost against the tokens Hermes spent meanwhile.
// Services report whole percents, so a stretch must lose this much before it says anything.
const WORTH_POINTS = 5
const tokensOf = x => x.input + x.output + x.read + x.write

// `owns` tells which calls the contract pays for. Use outside Hermes lowers the balance without any
// call here, so it can only make an allowance look smaller: stretches far below the others are left out.
function worth(history, contract, label, owns) {
  const spend = history?.spend, runs = [], left = { outside: 0, mixed: 0 }
  const calls = (spend?.rows || []).filter(owns)
  if (!calls.length) return null
  const points = history.samples.map(s => ({ at: s.at, row: s.rows.find(r => r[0] === contract && r[1] === label) })).filter(p => p.row)
  const fresh = () => ({ drop: 0, input: 0, output: 0, read: 0, write: 0, usd: 0 })
  let run = fresh()
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], drop = a.row[2] - b.row[2]
    const found = calls.filter(c => c.from >= a.at && c.to <= b.at)
    const refilled = drop < 0 || (a.row[3] != null && a.row[3] <= b.at)
    // Nothing is known of the time before counting began or across a long gap.
    if (refilled || a.at < spend.since || b.at - a.at > 9000) { run = fresh(); continue }
    if (!found.length && drop > 1) { left.outside += drop; run = fresh(); continue }
    run.drop += drop
    for (const c of found) {
      for (const k of ['input', 'output', 'read', 'write']) run[k] += c[k]
      run.usd = c.usd == null || run.usd == null ? null : run.usd + c.usd
    }
    if (run.drop < WORTH_POINTS) continue
    if (tokensOf(run) > 0) runs.push(run)
    else left.outside += run.drop
    run = fresh()
  }
  if (!runs.length) return { ...left, progress: run.drop }
  const priced = runs.every(r => r.usd != null), rate = r => (priced ? r.usd : tokensOf(r)) / r.drop
  const typical = runs.map(rate).sort((a, b) => a - b)[Math.round((runs.length - 1) * .75)], total = fresh()
  for (const r of runs) {
    if (rate(r) < typical / 2) { left.mixed += r.drop; continue }
    for (const k of Object.keys(total)) total[k] += r[k] ?? 0
  }
  if (!priced) total.usd = null
  return { ...left, ...total, full: { usd: priced ? 100 * total.usd / total.drop : null, tokens: 100 * tokensOf(total) / total.drop } }
}

const amount = n => n >= 1e9 ? (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(0) + 'k' : String(Math.round(n))
const dollars = n => '$' + (n < 10 ? n.toFixed(2) : Math.round(n).toLocaleString('en-US'))
const useHistory = () => useQuery({ queryKey: [id, useGateway(), 'history'], queryFn: () => host.request(rpc + 'history', {}), retry: false, staleTime: 300000, refetchInterval: 900000, refetchOnWindowFocus: false })

function Worth({ p, owns }) {
  const q = useHistory()
  return h('div', null, p.rows.filter(w => ['short', 'week', 'month'].includes(w.kind)).map((w, i) => {
    const x = worth(q.data, p.id, w.label, owns)
    if (!x) return null
    if (!x.full) return h('div', { key: i, className: 'sub' }, t('worthWait', windowName(w), Math.max(0, x.progress).toFixed(0), WORTH_POINTS))
    const say = share => [x.full.usd != null && dollars(x.full.usd * share), t('tokens', amount(x.full.tokens * share))].filter(Boolean).join(' / ')
    return tip(t('worthHelp'), h('div', null, h('strong', null, t('worthFull', windowName(w), say(1))), w.left != null && ' · ' + t('worthLeft', say(w.left / 100)),
      small([t('worthBasis', x.drop.toFixed(0), x.usd != null ? dollars(x.usd) : '', ...['input', 'output', 'read', 'write'].map(k => amount(x[k]))),
        x.outside + x.mixed > 0 && t('worthOutside', (x.outside + x.mixed).toFixed(0))].filter(Boolean).join(' · '))), i)
  }))
}
