import assert from 'node:assert/strict'
import test from 'node:test'
import { load, nodes, text } from './harness.mjs'

const { capacity, describeWindow, forecast, rateValues, split, Burst, QuotaLine, percent1, bundles } = load('ja')
const now = Date.now()
const at = (label, remaining, hours) => ({ label, remaining, reset: hours == null ? null : new Date(now + hours * 3600000).toISOString() })
const make = (provider, ...windows) => ({ id: provider, provider, name: provider, details: [], fetched: new Date(now).toISOString(), windows })
const plan = (c, rates = rateValues(c)) => forecast(c, now, rates).rows
const line = w => text(QuotaLine({ w, now }))
const short = { left: 50, reset: 4, hours: 5, rate: 10 }, week = { left: 100, reset: 24, hours: 168 }

test('capacity counts refills strictly before the deadline', () => {
  assert.equal(capacity([short, week]), 45) // hours 4, 9, 14, 19; not 24
  assert.equal(capacity([{ ...short, reset: 28308 / 3600000 }, { ...week, reset: 18028308 / 3600000 }]), 15)
  assert.equal(capacity([short, { ...week, reset: 24.1 }]), 55)
  assert.equal(capacity([short, { ...week, left: 12 }]), 12)
  assert.equal(capacity([{ ...short, rate: null }, week]), null)
  assert.equal(capacity([{ ...short, reset: null }, week]), null)
  assert.equal(capacity([short, { ...week, left: 8, reset: 6, rate: 50 }, { left: 100, reset: 10, hours: 720 }]), 12.5)
})
test('an untouched 5h window starts now; a passed reset is unknown', () => {
  assert.equal(describeWindow(at('Session', 100, null), now, null).reset, 5)
  assert.ok(describeWindow(at('Session', 100, 5), now, new Date(now).toISOString()).rollingStart)
  assert.ok(!describeWindow(at('Session', 100, 4), now, new Date(now).toISOString()).rollingStart)
  assert.ok(!describeWindow(at('Session', 99, null), now, null).rollingStart)
  assert.equal(describeWindow(at('Weekly', 40, -1), now).left, null)
})
test('default rates, and typed ones win', () => {
  const codex = make('openai-codex', at('Session', 50, 4), at('Weekly', 100, 120))
  assert.equal(rateValues(codex)['Session>Weekly'], 16)
  assert.equal(rateValues(codex, { 'Session>Weekly': '' })['Session>Weekly'], '')
  assert.deepEqual(rateValues({ ...codex, provider: 'other', rates: { 'Session>Weekly': 50 } }), { 'Session>Weekly': 50 })
  assert.deepEqual(rateValues(make('opencode-go', at('Session', 1, 1), at('Monthly', 1, 1))), { 'Session>Monthly': 20 })
  assert.equal(plan(codex)[1].deadline.cycles, 6.25)
})
test('three windows: loss and ticks', () => {
  const [, w, m] = plan(make('opencode-go', at('Session', 50, 4), at('Weekly', 100, 9), at('Monthly', 95, 14)))
  assert.deepEqual([w.cap, w.loss, m.cap, m.loss], [60, 40, 50, 45])
  assert.match(line(w), /使い切れない分 40.0%/)
  assert.match(QuotaLine({ w: m, now }).props['aria-label'], /期限までの自動回復.*5h 2回.*週間 1回/)
})
test('the wider window caps the narrower one, cascading', () => {
  const [s, w, m] = plan(make('opencode-go', at('Session', 100, 4), at('Weekly', 50, 120), at('Monthly', 5, 700)))
  assert.deepEqual([w.reach, s.reach, m.reach], [10, 25, undefined])
  assert.deepEqual(split(w), { fill: 10, blocked: 40 })
  const [, blocked, usable] = nodes(Burst({ w: s, now })).filter(n => n.tag === 'circle')
  assert.deepEqual([blocked.props.stroke, blocked.props.strokeDasharray, usable.props.strokeDasharray], ['var(--blocked)', '75 100', '25 100'])
  assert.match(text(Burst({ w: s, now })), /100%/) // the centre keeps the raw balance
})
test('an empty or refilling longer window decides what a shorter one can still do', () => {
  const go = (session, week, month) => plan(make('opencode-go', at('Session', ...session), at('Weekly', ...week), at('Monthly', ...month)))
  const [, w] = go([50, 4], [80, 3], [0, 240])
  assert.deepEqual([w.cap, w.loss, split(w)], [20, 60, { fill: 0, blocked: 20 }])
  // The month refills in 2 h, so its last 5 points do not limit a session that lasts 4 h.
  const [s] = go([100, 4], [100, 100], [5, 2])
  assert.deepEqual(split(s), { fill: 100, blocked: 0 })
  assert.deepEqual(split(go([50, -0.01], [80, 100], [5, 2])[1]), { fill: 80, blocked: 0 }) // session unknown for a moment
})
test('month length: calendar, Go billing cycle, otherwise asked', () => {
  const cycle = Date.parse('2026-12-20T14:03:11Z')
  const month = (provider, reset, rates = {}, when = cycle) => forecast(make(provider, { label: 'Monthly', remaining: 92, reset }), when, rates).rows[0]
  assert.equal(month('opencode-go', '2027-01-05T14:03:11Z').hours, 31 * 24)
  assert.match(line(month('opencode-go', '2027-01-05T14:03:11Z')), /消費 8.0%.*均等 48.4%.*40.4pt 遅れ/)
  assert.equal(month('opencode-go', '2027-01-05T14:03:11Z', { 'days:Monthly': 30 }).hours, 720)
  assert.equal(month('other', '2027-01-05T14:03:11Z').pace, null)
  assert.equal(month('other', '2027-01-01T00:00:00Z').hours, 31 * 24)
  assert.equal(month('other', '2027-01-01T00:00:00Z', { 'days:Monthly': 30 }).hours, 720) // a typed period wins
  assert.equal(month('opencode-go', '2028-02-29T00:00:00Z', {}, Date.parse('2028-02-15')).pace, null)
  assert.match(line(month('opencode-go', null)), /日時未提供/)
})
test('per-model weekly caps stay outside the chain', () => {
  const rows = plan(make('claude-subscription-x', at('Session', 98, 4), at('Weekly', 60, 84), at('Current week (Opus)', 70, 84), at('Fable week', 70, 84)))
  assert.deepEqual(rows.map(w => w.kind), ['short', 'week', 'model', 'model'])
  assert.ok(rows[1].cap > 0)
  assert.equal(rows[2].rule, undefined)
})
test('an announced reset is the deadline and restarts the window', () => {
  const soon = (hours, ...windows) => ({ at: new Date(now + hours * 3600000).toISOString(), windows })
  const codex = more => ({ ...make('openai-codex', at('Session', 50, 4), at('Weekly', 100, 120)), ...more })
  const [s, w] = plan(codex({ announced: [soon(24)] }))
  assert.deepEqual([s.announced, w.reset, w.hours, w.cycle], [undefined, 24, 72, 168])
  // 50% now, then refills at 4, 9, 14 and 19 h; one full 5h window is 16 points.
  assert.deepEqual([w.cap, w.loss, w.refills, w.ticks.length], [72, 28, [['short', 4]], 4])
  assert.equal(+w.pace.toFixed(3), 33.333)
  assert.match(line(w), /予告リセット .*使い切れない分 28.0%/)
  // Only the week is reset, or only the 5h window: the other keeps its schedule.
  assert.equal(plan(codex({ announced: [soon(2, 'Weekly')] }))[0].reset, 4)
  const near = plan(codex({ announced: [soon(2, 'Session')] }))
  assert.deepEqual([near[0].reset, near[1].reset], [2, 120])
  // A later one gives the 5h window an extra refill at 6 h, restarting from there: 4, 6, 11.
  assert.deepEqual(plan({ ...codex(), windows: [at('Session', 50, 4), at('Weekly', 100, 12)], announced: [soon(6, 'Session')] })[1].refills, [['short', 3]])
  // An early session reset restarts at 2 h: 8 points before it, then 16 each at 2 and 7 h.
  const early = plan({ ...codex(), windows: [at('Session', 50, 4), at('Weekly', 80, 8)], announced: [soon(2, 'Session')] })[1]
  assert.deepEqual([early.cap, early.loss], [40, 40])
  for (const announced of [[soon(-1)], [soon(130)]]) assert.equal(plan(codex({ announced }))[1].cap, plan(codex())[1].cap)
  assert.equal(plan({ ...codex(), windows: [at('Session', 100, null), at('Weekly', 100, 120)], announced: [soon(3)] })[1].cap, 16)
})
test('worth sets lost balance against tokens and leaves outside use out', () => {
  const { worth } = load('ja'), H = 3600
  // [balance after each hour, dollars Hermes spent in that hour]
  const history = (steps, more = {}) => ({ samples: steps.map(([left, , reset = 1e6], i) => ({ at: i * H, rows: [['c', 'Weekly', left, reset]] })),
    spend: { since: 0, rows: steps.flatMap(([, usd], i) => i && usd ? [{ from: (i - 1) * H, to: i * H, provider: 'c', input: usd * 10, output: 0, read: usd * 90, write: 0, usd, ...more }] : []) } })
  const run = (steps, more) => worth(history(steps, more), 'c', 'Weekly', c => c.provider === 'c')
  assert.deepEqual(run([[100], [97, 6], [94, 6], [88, 12]]).full, { usd: 200, tokens: 20000 })
  assert.equal(run([[100], [99, 2]]).progress, 1)
  // 20pt lost with no call at all, then 10pt with outside use mixed in.
  const x = run([[100], [90, 20], [70, 0], [60, 20], [50, 20], [40, 4]])
  assert.deepEqual([x.full.usd, x.outside, x.mixed], [200, 20, 10])
  assert.deepEqual(run([[50], [40, 20], [100, 20, 5 * H], [90, 20]]).drop, 20) // the refill itself is skipped
  assert.equal(run([[100], [90, 20]], { usd: null }).full.usd, null)
  assert.equal(run([[100], [90, 20]], { provider: 'other' }), null)
  // Five single points lost without any call are outside use, not a worthless allowance.
  const idle = run([[100, 0], [99, 2], [100, 0, 2 * H], ...[99, 98, 97, 96, 95, 94].map(n => [n, 0])])
  assert.deepEqual([idle.full, idle.outside], [undefined, 5])
  assert.equal(run([[100], [90, 20], [80, 2]]).full.usd, 200) // two stretches, one mixed
  const late = history([[100], [90, 5], [80, 20]]); late.spend.since = 10
  assert.equal(worth(late, 'c', 'Weekly', () => true).full.usd, 200) // the partly recorded hour is not used
})
test('the strict mark is the moment waste begins', () => {
  const strict = (c, rates = rateValues(c)) => forecast(c, now, rates, true).rows, H = 3600000
  const codex = (left, more) => ({ ...make('openai-codex', at('Session', 50, 4), at('Weekly', left, 24)), ...more })
  const start = c => { const d = strict(c)[1].deadline; return d && +((d.at - now) / H).toFixed(3) }
  // One full 5h window is 16 points; refills at 4, 9, 14 and 19 h.
  assert.deepEqual([start(codex(20)), start(codex(40)), start(codex(10)), start(codex(100))], [19, 14, 24, null])
  assert.equal(+strict(codex(20))[1].deadline.pos.toFixed(3), +(500 / 168).toFixed(3))
  assert.equal(strict(codex(10))[1].deadline.pos, null) // nothing is lost before the reset itself
  // An unused 5h window opens on first use, so the mark is whole windows before the deadline, not a point of a fixed grid.
  const idle = { ...make('openai-codex', at('Session', 50, 3), at('Weekly', 20, 24)) }
  assert.equal(start(idle), 19)
  // The forecast agrees: no loss a minute before the mark, loss a minute after it.
  for (const [minute, lost] of [[-1, false], [1, true]]) {
    const then = now + 19 * H + minute * 60000
    const [, w] = forecast({ ...codex(20), fetched: new Date(then).toISOString(), windows: [{ ...at('Session', 100, 0), reset: null }, at('Weekly', 20, 24)] }, then, { 'Session>Weekly': 16 }).rows
    assert.equal(w.loss > 0, lost)
  }
  // A week that refills just before the month ends adds only what the 5h window can still spend.
  const go = strict(make('opencode-go', at('Session', 100, 4), at('Weekly', 100, 9), at('Monthly', 40, 14)))[2]
  assert.equal((go.deadline.at - now) / H, 9)
  assert.match(line(go) + QuotaLine({ w: go, now }).props['aria-label'], /失効開始/)
  assert.equal(plan(codex(20))[1].deadline.cycles, 1.25) // the usual mark stays the default
})
test('an announced window is matched whatever its case', () => {
  const [, w] = plan({ ...make('openai-codex', at('Session', 50, 4), at('Weekly', 80, 120)), announced: [{ at: new Date(now + 24 * 3600000).toISOString(), windows: ['weekly'] }] })
  assert.equal(Math.round(w.reset), 24)
})
test('optional fields may be missing', () => {
  assert.equal(plan({ ...make('x', at('Session', 50, 4), at('Weekly', 50, 90)), provider: null }).length, 2)
  assert.match(QuotaLine({ w: { ...plan(make('x', at('Credits', 50, null)))[0], detail: '5 / 10 USD' }, now }).props['aria-label'], /5 \/ 10 USD/)
})
test('percent keeps one decimal and never rounds to a false zero or full', () => {
  for (const [v, e] of [[37, '37.0%'], [0, '0.0%'], [100, '100.0%'], [0.04, '<0.1%'], [99.96, '>99.9%'], [null, '—']]) assert.equal(percent1(v), e)
})
test('both languages define the same strings', () => {
  assert.deepEqual(Object.keys(bundles.ja).sort(), Object.keys(bundles.en).sort())
  for (const [key, value] of Object.entries(bundles.en)) assert.equal(typeof bundles.ja[key], typeof value, key)
})
