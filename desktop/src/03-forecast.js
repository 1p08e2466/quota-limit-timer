// Pure planning arithmetic: what can still be used before each deadline.
// Compare integer milliseconds: a fractional hour plus 5h can round below a simultaneous deadline.
const ms = hours => Math.round(hours * 3600000)

// Each step is a fixed refill. Spend available capacity immediately, carrying unused
// short balances across wider resets. A refill at the deadline cannot be used.
// A window refills at `reset`, then every `cycle` hours. An announced reset (`extra`, hours from
// now) refills it early and starts a new cycle there. Times are milliseconds, before `until` only.
const cycleOf = w => w.cycle ?? w.hours
function nextRefill(w, at) {
  const step = ms(cycleOf(w)), early = (w.extra || []).map(ms).find(x => x > at && !(x >= at + step && step > 0))
  return early ?? (step > 0 ? at + step : Infinity)
}
function refillTimes(w, until) {
  const times = []
  for (let at = ms(w.reset); at < until && times.length < 5000; at = nextRefill(w, at)) times.push(at)
  return times
}
// What can still be used of `chain[k]`. Longer windows after it limit the spending too.
// A 5h window that has run out opens again only when it is used, so its next refill counts from then.
const opensOnUse = w => w.kind === 'short'
function capacity(chain, k = chain.length - 1) {
  if (chain.some((x, i) => !Number.isFinite(x.left) || (i <= k && !(Number.isFinite(x.reset) && x.reset > 0)))) return null
  const target = chain[k], end = ms(target.reset), units = chain.map(() => 1), pool = chain.map(x => x.left)
  for (let i = chain.length - 2; i >= 0; i--) {
    const { rate } = chain[i], hours = cycleOf(chain[i])
    if (!(rate > 0 && rate <= 100) || (i < k && !(hours > 0 && Number.isFinite(hours)))) return null
    units[i] = units[i + 1] * rate / 100
  }
  const idle = chain.map((x, i) => i !== k && !!(x.idle ?? x.rollingStart))
  const next = chain.map((x, i) => i === k || idle[i] || !Number.isFinite(x.reset) ? Infinity : ms(x.reset))
  for (let at = 0; at < end;) {
    const spend = Math.min(...pool.map((n, i) => n * units[i]))
    for (let i = 0; i < pool.length; i++) pool[i] = Math.max(0, pool[i] - spend / units[i])
    if (pool[k] < 1e-9) break
    idle.forEach((yes, i) => { if (yes && pool[i] < 100 - 1e-9) { idle[i] = false; next[i] = nextRefill(chain[i], at) } })
    at = Math.min(...next)
    next.forEach((time, i) => {
      if (time !== at || at === Infinity) return
      pool[i] = 100
      idle[i] = opensOnUse(chain[i])
      next[i] = idle[i] ? Infinity : nextRefill(chain[i], at)
    })
  }
  return target.left - pool[k]
}

// The same windows `later` ms from now if nothing is spent until then.
const advance = (chain, later) => chain.map(w => {
  const extra = (w.extra || []).map(x => x - later / 3600000).filter(x => ms(x) > 0)
  if (opensOnUse(w) && ((w.idle ?? w.rollingStart) || ms(w.reset) <= later)) return { ...w, left: 100, idle: true, reset: cycleOf(w), extra }
  const past = refillTimes(w, later + 1), next = past.length ? nextRefill(w, past.at(-1)) : ms(w.reset)
  return { ...w, left: past.length ? 100 : w.left, reset: (next - later) / 3600000, extra }
})

// When part of the balance starts to be lost if nothing is spent from now on, in ms from now.
// Starting later costs a refill only at a refill of a fixed window, or whole 5h windows before one.
function wasteStart(chain, k, cap = capacity(chain, k)) {
  const { left, reset } = chain[k]
  if (cap == null || !(left > 0)) return null
  if (cap < left - 1e-6) return 0
  const end = ms(reset), short = chain.slice(0, k).find(opensOnUse), step = short ? ms(cycleOf(short)) : 0
  const fixed = [end, ...chain.flatMap((w, i) => i === k ? [] : w === short ? (w.extra || []).map(ms) : refillTimes(w, end))].filter(at => at <= end)
  const times = new Set(short && !short.rollingStart ? [ms(short.reset)] : [])
  for (const at of fixed) for (let t = at; t > 0; t = step > 0 ? t - step : 0) times.add(t)
  const tried = [...times].filter(at => at > 0 && at <= end).sort((a, b) => a - b)
  let low = 0, high = tried.length - 1
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (capacity(advance(chain, tried[mid] - 1), k) >= left - 1e-6) low = mid
    else high = mid - 1
  }
  return tried[low]
}

const refilling = (w, target) => Number.isFinite(target.reset) && target.reset > 0 && Number.isFinite(w.reset) && w.reset > 0 && cycleOf(w) > 0
const refillCounts = (shorter, target) => shorter.filter(w => refilling(w, target)).map(w => [w.kind, refillTimes(w, ms(target.reset)).length])
function refillTicks(shorter, target) {
  if (!(target.hours > 0) || !refilling(shorter, target) || 100 * cycleOf(shorter) / target.hours < 2) return []
  const total = ms(target.hours), end = ms(target.reset)
  return refillTimes(shorter, end).slice(0, 60).map(at => 100 * (end - at) / total).filter(pct => pct < 100).map(pct => +pct.toFixed(3))
}

// The time it takes to burn the balance flat out; past the reset timer, some of it is already lost.
function deadlineMark(shorter, target) {
  if (!(shorter.rate > 0) || !(cycleOf(shorter) > 0) || !(target.hours > 0)) return null
  if (!Number.isFinite(target.left) || target.left <= 0) return null
  const cycles = target.left / shorter.rate, hours = cycles * cycleOf(shorter)
  return { pos: Math.min(100, 100 * hours / target.hours), cycles, hours }
}

const windowKind = label => /^session$/i.test(label) ? 'short' : /^weekly$/i.test(label) ? 'week'
  // Per-model weekly caps run beside the shared week, never in its chain.
  : /^current week\b|.\sweek(ly)?$|.\s週間$/i.test(label) ? 'model' : /monthly/i.test(label) ? 'month' : ''

function describeWindow(w, now, fetched) {
  const kind = windowKind(w.label), stamp = Date.parse(w.reset)
  // An untouched 5h window starts on first use: services report no reset, or one that moves with every read.
  const rollingStart = kind === 'short' && w.remaining === 100 && (!w.reset || Math.abs(stamp - Date.parse(fetched) - 18000000) < 30000)
  // The same for a week, but only as a note: its deadline is already the furthest one possible.
  const waiting = rollingStart || (kind === 'week' && w.remaining === 100 && (!w.reset || Math.abs(stamp - Date.parse(fetched) - 604800000) < 30000))
  const at = rollingStart ? NaN : stamp, reset = rollingStart ? 5 : (at - now) / 3600000, date = new Date(at)
  let hours = { short: 5, week: 168, model: 168 }[kind] || 0
  // Only infer calendar length for a known first-of-month reset.
  if (kind === 'month' && date.getUTCDate() === 1) hours = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 0)).getUTCDate() * 24
  return { ...w, kind, at, reset, hours, rollingStart, waiting, left: reset <= 0 ? null : w.remaining }
}

// Go renews each billing month, not every 30 days. End-of-month clipping can hide the anchor; those stay manual.
function billingDays(provider, at) {
  if (provider !== 'opencode-go') return 0
  const date = new Date(at), year = date.getUTCFullYear(), month = date.getUTCMonth()
  const before = new Date(Date.UTC(year, month, 0)).getUTCDate(), days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return date.getUTCDate() === days && before > days ? 0 : Math.max(before, date.getUTCDate())
}

// An announced reset forfeits whatever is left at that moment, so when it comes before the
// window's own reset it becomes the deadline, and the period ends there.
function applyAnnounced(w, announced, now) {
  w.cycle = w.hours
  const times = announced.filter(a => !a.windows?.length || a.windows.some(label => label.toLowerCase() === w.label.toLowerCase())).map(a => Date.parse(a.at)).filter(at => at > now).sort((a, b) => a - b)
  if (!times.length || w.reset <= 0) return
  const first = (times[0] - now) / 3600000
  w.extra = times.map(at => (at - now) / 3600000)
  if (w.reset <= first) return
  w.announced = times[0]
  w.hours = w.hours > 0 && w.hours >= w.reset ? w.hours - w.reset + first : 0
  w.reset = first
  if (!w.rollingStart) w.at = times[0]
}

// `strict` replaces the rule-of-thumb mark by the moment waste begins.
function forecast(contract, now, rates, strict = false) {
  const rows = contract.windows.map(w => describeWindow(w, now, contract.fetched)), rules = []
  const unique = kind => { const found = rows.filter(w => w.kind === kind); return found.length === 1 ? found[0] : null }
  for (const w of rows) {
    const key = 'days:' + w.label
    if (w.kind === 'month' && (!w.hours || rates[key] > 0) && Number.isFinite(w.at)) {
      const inferred = w.hours / 24 || billingDays(contract.provider, w.at)
      rules.push({ key, type: 'period', label: w.label, inferred, max: 366 })
      w.hours = (Number(rates[key]) || inferred) * 24
    }
    applyAnnounced(w, contract.announced || [], now)
    w.pace = !w.rollingStart && w.hours > 0 && w.reset > 0 && w.reset <= w.hours + 0.001 ? 100 * Math.min(1, w.reset / w.hours) : null
  }
  const chain = [unique('short'), unique('week'), unique('month')].filter(Boolean)
  for (let i = 1; i < chain.length; i++) {
    const a = chain[i - 1], b = chain[i], key = a.label + '>' + b.label
    a.rate = Number(rates[key])
    rules.push({ key, type: 'rate', from: a.kind, to: b.kind, max: 100 })
    b.cap = capacity(chain.slice(0, i + 1))
    b.refills = refillCounts(chain.slice(0, i), b)
    b.ticks = refillTicks(a, b)
    b.deadline = deadlineMark(a, b)
    b.loss = b.cap == null ? null : Math.max(0, b.left - b.cap)
    b.missing = chain.slice(0, i).some(x => !x.rate)
  }
  // The longer windows' balances limit how much of a shorter one is usable. Without reset times
  // only the balances of this moment can be compared, cascading top-down.
  if (chain.length) chain.at(-1).effective = chain.at(-1).left
  for (let i = chain.length - 2; i >= 0; i--) {
    const w = chain[i], above = chain[i + 1].effective
    w.reach = w.rate > 0 && w.rate <= 100 && w.left != null && above != null ? Math.max(0, Math.min(100, 100 * above / w.rate)) : null
    w.effective = w.left == null ? null : Math.min(w.left, w.reach ?? w.left)
  }
  chain.forEach((w, i) => {
    let end = i
    while (chain[end].rate > 0 && chain[end + 1]?.left != null) end++
    const known = chain.slice(0, end + 1), usable = capacity(known, i)
    // Even when a shorter window is unknown, the longer ones and their refills are not.
    if (end > i) w.reach = usable ?? capacity(known.slice(i), 0) ?? w.reach
    if (!i || !strict) return
    const start = wasteStart(known, i, usable)
    w.deadline = start > 0 ? { at: now + start, pos: w.hours > 0 && start < ms(w.reset) ? Math.min(100, 100 * (ms(w.reset) - start) / ms(w.hours)) : null } : null
  })
  return { ...contract, rows, rules }
}

// Split a balance into the usable part and the part the wider window cannot cover.
function split(w) {
  const basis = w.cap ?? w.left
  if (basis == null || w.reach == null || w.reach >= basis) return { fill: basis, blocked: 0 }
  return { fill: w.reach, blocked: basis - w.reach }
}

// Defaults; a rate the user typed always wins, including an emptied field.
function rateValues(contract, stored = {}) {
  const has = label => contract.windows.some(w => w.label === label), defaults = {}
  if (has('Session')) {
    // Codex and Claude: measured on Plus / Pro from two unused windows, 2026-12-22.
    if (contract.provider === 'openai-codex' || contract.provider === 'anthropic' || contract.provider?.startsWith('claude-subscription-')) defaults['Session>Weekly'] = 16
  }
  if (contract.provider === 'opencode-go') {
    // https://opencode.ai/docs/console/go/#usage-limits — 5h = 20% and week = 50% of month.
    if (has('Session') && has('Weekly')) defaults['Session>Weekly'] = 40
    if (has('Weekly') && has('Monthly')) defaults['Weekly>Monthly'] = 50
    if (has('Session') && !has('Weekly') && has('Monthly')) defaults['Session>Monthly'] = 20
  }
  return { ...defaults, ...contract.rates, ...stored }
}
