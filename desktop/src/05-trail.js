// The recorded balances as lines. The server stores samples only; everything shown is derived here.
const trailDays = [2, 7, 14]

// A window that refilled between two samples: count only what is certainly spent since the refill.
function trailSpend(a, b) {
  const reset = a.reset != null && a.reset <= b.at
  return { reset, used: reset ? 100 - b.left : Math.max(0, a.left - b.left) }
}
function quotaTrail(samples, days, now = Date.now() / 1000) {
  const start = now - days * 86400, series = new Map(), hours = Array(24).fill(0)
  for (const sample of samples) if (sample.at >= start && sample.at <= now) for (const [contract, label, left, reset] of sample.rows) {
    const key = contract + '\n' + label
    if (!series.has(key)) series.set(key, { label, points: [], line: [], used: 0, unused: [] })
    series.get(key).points.push({ at: sample.at, left, reset })
  }
  for (const s of series.values()) {
    s.low = Math.min(...s.points.map(p => p.left))
    s.points.forEach((p, i) => {
      const last = s.points[i - 1]
      if (last) {
        const { reset, used } = trailSpend(last, p)
        s.used += used
        if (reset) {
          s.unused.push(last.left)
          // A refill is a step at its own time, not a slope between two samples.
          const at = Math.max(last.at, last.reset)
          s.line.push([at, last.left], [at, 100])
        }
        if (windowKind(s.label) === 'short') hours[new Date(p.at * 1000).getHours()] += used
      }
      s.line.push([p.at, p.left])
    })
  }
  return { start, now, series, hours }
}

function TrailRow({ s, label, trail }) {
  const x = at => +(1000 * (at - trail.start) / (trail.now - trail.start)).toFixed(2), last = s.points.at(-1)
  const words = [t('trailUsed', s.used.toFixed(0)), t('trailLow', percent1(s.low)),
    s.unused.length > 0 && t('trailUnused', percent1(s.unused.reduce((a, b) => a + b) / s.unused.length))].filter(Boolean).join(' · ')
  const line = s.line.map(([at, left]) => `${x(at)} ${+(100 - left).toFixed(2)}`).join('L')
  return h('div', { className: 'qtrailRow' }, h('span', null, label),
    h('svg', { viewBox: '0 0 1000 100', preserveAspectRatio: 'none', role: 'img', 'aria-label': `${label} ${words}` },
      h('path', { d: `M${x(s.line[0][0])} 100L${line}L${x(last.at)} 100z`, fill: 'var(--pool)', opacity: .18 }),
      h('path', { d: 'M' + line, fill: 'none', stroke: 'var(--pool)', strokeWidth: 2, strokeLinejoin: 'round', strokeLinecap: 'round', vectorEffect: 'non-scaling-stroke' })),
    // In brackets: the last record, because there is no current balance.
    h('b', null, last.at === trail.now ? percent1(last.left) : `(${percent1(last.left)})`), small(words))
}

function QuotaTrail({ prefs, services, look, now }) {
  const q = useHistory(), saved = prefs.get('trailDays', 2), days = trailDays.includes(saved) ? saved : 2
  // The line ends at the live balance rather than at the last hourly record.
  const live = { at: now / 1000, rows: services.flatMap(p => p.rows.filter(w => w.left != null).map(w => [p.id, w.label, w.left, Number.isFinite(w.at) ? w.at / 1000 : null])) }
  const trail = quotaTrail([...(q.data?.samples || []), live], days, live.at)
  const groups = services.map(p => ({ p, rows: p.rows.map(w => ({ w, s: trail.series.get(p.id + '\n' + w.label) })).filter(x => x.s)
    .sort((a, b) => (b.w.kind === 'short') - (a.w.kind === 'short')) })).filter(g => g.rows.length)
  const all = groups.flatMap(g => g.rows.map(({ w, s }) => ({ name: `${look.name(g.p)} ${windowName(w)}`, s, wide: w.kind !== 'short' })))
  const most = all.filter(x => x.wide && x.s.used >= .5).sort((a, b) => b.s.used - a.s.used)[0]
  const low = [...all].sort((a, b) => a.s.low - b.s.low)[0], peak = Math.max(...trail.hours)
  return h('div', { className: 'qtrail' },
    h('div', { className: 'row' }, trailDays.map(n => h('button', { key: n, type: 'button', className: 'pill', 'aria-pressed': n === days, onClick: () => prefs.set('trailDays', n) }, t('trailDays', n)))),
    q.error ? note(t('trailError')) : !q.data?.samples?.length || !all.length ? small(t(q.isFetching ? 'loading' : 'trailEmpty')) : [
      h('div', { key: 'sum', className: 'qtrailSum' },
        h('div', null, small(t('trailMost')), h('strong', null, most ? most.name : '—'), most && small(t('trailUsed', most.s.used.toFixed(1)))),
        h('div', null, small(t('trailLowest')), h('strong', null, low.name), small(t('trailLow', percent1(low.s.low)))),
        h('div', null, small(t('trailHours')), h('div', { className: 'qtrailHours', role: 'img', 'aria-label': peak > 0 ? `${trail.hours.indexOf(peak)}:00` : '—' },
          trail.hours.map((n, i) => tip(`${i}:00 ${n.toFixed(0)}pt`, h('i', { style: { height: (peak > 0 ? Math.max(4, n / peak * 100) : 4) + '%', opacity: n > 0 ? 1 : .25 } }), i))),
          h('small', { className: 'qtrailAxis' }, h('span', null, '0'), h('span', null, '12'), h('span', null, '23')))),
      ...groups.map(({ p, rows }) => h('div', { key: p.id, className: 'qtrailGroup', style: look.style(p) }, h('strong', null, look.name(p)),
        h('div', null, rows.map(({ w, s }) => h(TrailRow, { key: w.label, s, label: windowName(w), trail }))))),
      h('small', { key: 'axis', className: 'qtrailAxis qtrailDates' }, h('span', null, dayOf(trail.start * 1000)), h('span', null, dayOf((trail.start + trail.now) * 500)), h('span', null, t('now')))])
}
