// The ring, the bars and the words beside them.
// Bar values always carry one decimal, so every row has the same width.
const percent1 = n => n == null ? '—' : n > 0 && n < 0.05 ? '<0.1%' : n < 100 && n >= 99.95 ? '>99.9%' : n.toFixed(1) + '%'
const percent0 = n => n > 0 && n < 1 ? '<1%' : n < 100 && n > 99 ? '>99%' : Math.round(n) + '%'
const points = n => percent1(n).replace('%', 'pt')
const balance = w => w.left == null && w.count != null && !(w.reset <= 0) ? t('times', w.count) : percent1(w.left)

function clock(left, compact) {
  if (!Number.isFinite(left)) return '—'
  if (left <= 0) return t('due')
  const s = Math.ceil(left / 1000), m = Math.floor(s / 60), hours = Math.floor(m / 60), pad = String(s % 60).padStart(2, '0')
  if (compact) return hours >= 24 ? `${Math.floor(hours / 24)}d ${hours % 24}h` : hours ? `${hours}h ${m % 60}m` : `${m}m${pad}s`
  return hours >= 24 ? t('days', Math.floor(hours / 24), hours % 24) : hours ? t('hours', hours, m % 60) : t('minutes', m, pad)
}
const countdown = (w, now, compact) => w.rollingStart ? t('full') : !Number.isFinite(w.at) && w.left === 100 ? t('noTime') : clock(w.at - now, compact)
const windowName = w => ({ short: t('short'), week: t('week') })[w.kind] || (w.label === 'Monthly' ? t('month') : w.label.replace(/ \(monthly\)$/i, ' ' + t('month').toLowerCase()))

function paceText(w) {
  if (w.left == null || !w.kind || w.rollingStart) return ''
  const used = t('used', percent1(100 - w.left))
  if (w.pace == null) return used + ' / ' + t('evenUnknown', t(Number.isFinite(w.at) ? 'checkPeriod' : 'noReset'))
  const gap = w.left - w.pace
  return used + ' / ' + t('even', percent1(100 - w.pace)) + ' · ' +
    (Math.abs(gap) < 1e-7 ? t('onPace') : t(gap > 0 ? 'behind' : 'ahead', points(Math.abs(gap))))
}

// "14.60 / 14.99 USD" is what was used, not what is left.
const amountOf = w => w.reset <= 0 || !w.detail ? '' : /^[\d.,]+ \/ [\d.,]+ \S+$/.test(w.detail) ? t('used', w.detail) : w.detail
// Only what the row does not show already; info() is the full text for screen readers and the details.
function brief(w) {
  return [amountOf(w), w.waiting ? t('notStarted') : !w.announced && w.reset > 0 && Number.isFinite(w.at) && t('resetsAt', timeOf(w.at)),
    w.kind === 'short' && split(w).blocked > 1e-7 && t('blocked', percent1(split(w).blocked))].filter(Boolean).join(' · ')
}
const briefly = (w, node) => h(Tip, { label: brief(w), ...quiet }, node)

function info(w, now) {
  const { fill, blocked } = split(w)
  return [t('left', windowName(w), balance(w)), w.waiting && t('assumed'), w.announced ? t('announced', timeOf(w.announced)) : Number.isFinite(w.at) && timeOf(w.at), paceText(w),
    w.missing && t('noRate'),
    w.loss > 1e-7 && t('lost', percent1(w.loss)),
    blocked > 1e-7 && t('blocked', percent1(blocked)) + ` (${t('usable', percent1(fill))})`,
    w.deadline?.at && t('wasteFrom', timeOf(w.deadline.at)),
    w.deadline?.cycles && t('deadline', w.deadline.cycles.toFixed(1), w.deadline.hours.toFixed(1)),
    w.refills?.length > 0 && t('refills', w.refills.map(([kind, n]) => t('refill', t(kind === 'short' ? 'shortUnit' : 'weekUnit'), n)).join(' · ')),
    amountOf(w)].filter(Boolean).join('  ·  ')
}

function QuotaLine({ w, now }) {
  const lost = w.loss > 1e-7, { fill, blocked } = split(w), text = info(w, now), pace = paceText(w)
  const pos = x => ({ left: `clamp(4px,${x}%,100% - 4px)` })
  return h('div', { className: 'qline', 'aria-label': text }, h('span', null, windowName(w)),
    briefly(w, h('div', { className: 'qbar' }, w.left != null && h('div', { className: 'qfill', style: { width: fill + '%' } }),
      blocked > 1e-7 && h('div', { className: 'blocked', style: { width: blocked + '%' } }),
      lost && h('div', { className: 'waste', style: { width: w.loss + '%' } }),
      ...(w.ticks || []).map((x, i) => h('i', { key: 't' + i, className: 'qtick', style: { left: x + '%' }, 'aria-hidden': true })),
      w.deadline?.pos != null && h('i', { className: 'qdead', style: pos(w.deadline.pos), 'aria-hidden': true }),
      w.left != null && w.pace != null && h('i', { className: 'qmark', style: pos(w.pace) }),
      h('span', { className: 'qvalue' }, balance(w)))),
    h('div', { className: 'qtime' }, countdown(w, now)),
    (pace || w.missing || blocked > 1e-7 || w.announced) && h('div', { className: 'qestimate' }, w.announced && h('b', null, t('announced', timeOf(w.announced))), pace && tip(t('tip_pace'), h('span', { className: 'help' }, pace)),
      w.missing && h('span', null, t('noRate')),
      lost && tip(t('tip_waste'), h('strong', { className: 'help' }, t('lost', percent1(w.loss)))),
      blocked > 1e-7 && tip(t('tip_blocked'), h('strong', { className: 'help', style: { color: 'var(--blocked)' } }, t('blocked', percent1(blocked))))))
}

function Burst({ w, now }) {
  const boundary = left => `rotate(${(100 - left) * 3.6} 24 24)`
  const circle = (stroke, props = {}) => h('circle', { cx: 24, cy: 24, r: 20, fill: 'none', stroke, strokeWidth: 5, pathLength: 100, ...props })
  const text = info(w, now), { fill, blocked } = split(w)
  return briefly(w, h('div', { className: 'qshort', 'aria-label': text },
    h('div', { className: 'qring' }, h('svg', { viewBox: '0 0 48 48', 'aria-hidden': true }, circle('var(--empty)'),
      ...[blocked > 1e-7 && circle('var(--blocked)', { strokeDasharray: `${blocked} 100`, transform: boundary(w.left) }),
        fill != null && circle('var(--pool)', { strokeDasharray: `${fill} 100`, transform: boundary(fill) })].filter(Boolean),
      w.pace != null && h('path', { d: 'M40 24H48', stroke: 'var(--pace,CanvasText)', strokeWidth: 3, transform: boundary(w.pace) })),
    w.left == null ? balance(w) : percent0(w.left)),
    h('span', null, countdown(w, now, true))))
}

function ruleText(rule) {
  if (rule.type === 'period') return t('period', windowName({ label: rule.label, kind: 'month' })) + (rule.inferred ? t('automatic', rule.inferred) : '')
  return t('rate', t(rule.from), t(rule.to))
}
function Rates({ rules, values, save }) {
  return h('div', { className: 'rates' }, h('strong', null, t('ratesTitle')), small(t('ratesHelp')),
    rules.map(rule => h('label', { key: rule.key, className: 'row apart' }, ruleText(rule), h('input', { type: 'number', inputMode: 'decimal', min: 0.01, max: rule.max, step: 'any',
      placeholder: t('unset'), value: values[rule.key] ?? '', onChange: e => {
        const v = e.target.value
        if (v === '' || (+v >= 0 && +v <= rule.max)) save({ [rule.key]: v })
      } }))), small(t('ratesNote')))
}

function Service({ p, now, values, save, name, status, style, owns }) {
  const [open, toggle] = useState(false), short = p.rows.filter(w => w.kind === 'short'), wide = p.rows.filter(w => w.kind !== 'short')
  return h('section', { className: 'qpanel', style },
    tip(t('detailsTitle'), h('button', { className: 'serviceToggle', 'aria-expanded': open, onClick: () => toggle(!open) }, h('strong', null, name),
      small([p.plan, p.resets > 0 && t('banked', p.resets), status, t(open ? 'close' : p.rules.length ? 'rates' : 'details')].filter(Boolean).join(' · ')))),
    h('div', null, short.map((w, i) => h(Burst, { w, now, key: i }))),
    h('div', { className: 'qwide' }, wide.map((w, i) => h(QuotaLine, { w, now, key: i })), !p.rows.length && small(p.details.join(' · ') || t('noBalance'))),
    open && h('div', { className: 'qextra' }, p.rows.map((w, i) => h('div', { key: 'w' + i }, info(w, now))), h(Worth, { p, owns }), p.details.map((d, i) => h('div', { key: 'd' + i, className: 'sub' }, d)),
      p.resets != null && small(t('banked', p.resets)),
      p.announced?.map((a, i) => h('div', { key: 'a' + i, className: 'sub' }, [t('announced', timeOf(Date.parse(a.at))), (a.windows || []).map(label => windowName({ label, kind: windowKind(label) })).join(' / '), a.note].filter(Boolean).join(' · '),
        a.url && h('a', { href: a.url, target: '_blank', rel: 'noreferrer' }, ' ' + t('sourceLink')))),
      p.rules.length > 0 && h(Rates, { rules: p.rules, values, save })))
}
