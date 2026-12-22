import assert from 'node:assert/strict'
import test from 'node:test'
import { load, nodes, text } from './harness.mjs'

const now = Date.now(), hour = 3600000, iso = ms => new Date(now + ms).toISOString()
const w = (label, remaining, ms) => ({ label, remaining, reset: iso(ms), detail: null })
const make = (id, windows, more = {}) => ({ id, provider: id, name: id, plan: 'Pro', details: [], source: null, error: null, fetched: iso(0), windows, ...more })
const claude = 'claude-subscription-directsdk', opus = 'claude-opus'
const contracts = [
  make('openai-codex', [w('Session', 100, 4 * hour), w('Weekly', 70, 110 * hour)]),
  make(claude, [w('Session', 54.5, 2 * hour + 60000), w('Weekly', 93.5, 86 * hour)], { name: 'Claude' }),
  make('opencode-go', [w('Session', 90, hour * 2), w('Weekly', 96, 120 * hour), w('Monthly', 86, 300 * hour)]),
  make('agy:Gemini', [w('Weekly', 84, 96 * hour)], { provider: 'agy', source: 'bridge' }), make('agy:Other', [w('Weekly', 84, 96 * hour)], { provider: 'agy', source: 'bridge' })]

function app(locale = 'en') {
  const data = new Map(), storage = { get: (k, d) => data.get(k) ?? d, set: (k, v) => data.set(k, v) }
  // Values read from a running Desktop: connectionId is null while the owner is known.
  const owner = { connectionId: 'gateway-1', profile: 'default' }
  const state = { activeSessionId: 's', focusedSessionId: 's', focusedStoredSessionId: 's', connectionId: null, gatewayProfile: 'default', profile: 'default', focusedSessionOwner: owner, model: opus, viewport: { width: 1600, narrow: false } }
  const x = { data, storage, state, asked: {}, calls: [], chat: { data: { model: opus, provider: claude } }, models: {}, snapshot: { data: { contracts, refreshing: false }, dataUpdatedAt: now }, history: { data: { samples: [] } } }
  x.host = { state, navigate: to => { x.at = to }, profileRoutes: async () => [{ ...owner }], requestProfile: async (route, method, params) => { x.calls.push([method, params]); return x.answer },
    request: async (method, params) => { x.calls.push(['own', method, params]); return x.answer } }
  x.api = load(locale, { host: x.host, useQuery: o => { const kind = o.queryKey.find(k => ['chat', 'models', 'snapshot', 'history'].includes(k)); x.asked[kind] = o; return { refetch() {}, ...x[kind] } } })
  x.page = () => x.api.Page({ storage }); x.strip = () => x.api.Strip({ storage })
  x.bar = () => nodes(x.strip()).find(n => n.props.className === 'qls')
  x.find = label => nodes(x.page()).find(n => n.props['aria-label'] === label)
  x.rows = () => nodes(x.page()).filter(n => n.props.className === 'serviceToggle').map(n => text(n.children[0]))
  return x
}

const zone = (name, run) => () => { const old = process.env.TZ; process.env.TZ = name; try { run() } finally { if (old === undefined) delete process.env.TZ; else process.env.TZ = old } }
test('page renders in both languages without contracts leaking undefined', () => {
  for (const locale of ['en', 'ja']) for (const trail of [false, true]) {
    const x = app(locale); x.data.set('trail', trail)
    x.history = { data: { samples: [{ at: now / 1000 - 7200, rows: [['openai-codex', 'Weekly', 80, null]] }, { at: now / 1000 - 3600, rows: [['openai-codex', 'Weekly', 70, null]] }] } }
    assert.equal(x.rows().length, 5)
    assert.doesNotMatch(text(x.page()), /undefined|NaN|\[object/)
  }
})
test('order, visibility, sorting, names, colours and rates persist', () => {
  const x = app(), press = label => nodes(x.page()).find(n => n.props['aria-label']?.startsWith(label)).props.onClick()
  press('Sort by 5h'); assert.equal(x.rows()[0], 'Claude')
  press('Sort by 5h'); assert.equal(x.rows()[0], 'openai-codex')
  press('Sort by 5h'); assert.deepEqual(x.data.get('sort'), {})
  x.data.set('order', x.api.moved(contracts, [], claude, -1)); assert.deepEqual(x.rows().slice(0, 2), ['Claude', 'openai-codex'])
  x.data.set('hidden', ['openai-codex']); assert.ok(!x.rows().includes('openai-codex'))
  x.find('Display name for Claude').props.onChange({ target: { value: 'Work' } }); assert.equal(x.rows()[0], 'Work')
  x.find('Balance colour for Claude').props.onChange({ target: { value: '#123456' } })
  assert.ok(nodes(x.page()).some(n => n.props.className === 'qpanel' && n.props.style['--pool'] === '#123456'))
})
test('the deadline mark can be switched to the strict one', () => {
  const x = app()
  assert.match(text(x.page()), /Expires unused/); assert.doesNotMatch(text(x.bar()) + x.bar().props.title, /Waste starts/)
  x.find('Deadline mark on the bar').props.onChange({ target: { value: 'strict' } })
  assert.equal(x.data.get('deadline'), 'strict')
  assert.match(x.bar().props.title, /Waste starts|Will expire/)
})
test('every mark, column and estimate explains itself in both languages', () => {
  for (const locale of ['en', 'ja']) {
    const x = app(locale), { tips } = { tips: () => nodes(x.page()).filter(n => /^(qkey|qheaders)$/.test(n.props.className)).flatMap(n => nodes(n)).filter(n => n.tag === 'span' && n.props.tip) }
    assert.equal(tips().length, 9)
    x.data.set('deadline', 'strict'); assert.equal(tips().length, 9)
    assert.deepEqual(Object.keys(x.api.bundles.en), Object.keys(x.api.bundles.ja))
  }
})
test('no slow browser tip is left on the page', () => {
  const x = app(); x.data.set('trail', true)
  assert.deepEqual(nodes(x.page()).filter(n => n.props.title && n.props.type !== 'color').map(n => n.props.title), [])
})
test('the tip of a bar or ring adds only what its row does not show', () => {
  const { forecast, brief, timeOf } = load(), say = (w, more) => brief(forecast({ ...make('q', [w]), ...more }, now, {}).rows[0]), at = iso(50 * hour), when = 'Resets ' + timeOf(Date.parse(at))
  assert.equal(say({ label: 'Weekly', remaining: 40, reset: at }), when)
  assert.equal(say({ label: 'API (monthly)', remaining: 2.6, reset: at, detail: '14.60 / 14.99 USD' }), 'Used 14.60 / 14.99 USD · ' + when)
  assert.equal(say({ label: 'Session', remaining: 100, reset: null }), 'Timer not started: it runs from your first use')
  assert.equal(say({ label: 'Weekly', remaining: 40, reset: iso(-1) }), '')
  assert.equal(say({ label: 'Weekly', remaining: 40, reset: at }, { announced: [{ at: iso(hour) }] }), '') // the row names it
})
test('a timer that has not started says so', () => {
  const { forecast, info } = load(), say = (label, ms) => info(forecast(make('q', [{ label, remaining: 100, reset: iso(ms) }]), now, {}).rows[0], now)
  for (const [label, hours] of [['Session', 5], ['Weekly', 168]]) {
    assert.match(say(label, hours * hour), /timer has not started/)
    assert.doesNotMatch(say(label, hours * hour - 600000), /not started/)
  }
})
test('manual resets and announcements are shown where they matter', () => {
  const x = app()
  x.snapshot = { data: { contracts: [{ ...contracts[0], resets: 2, announced: [{ at: iso(5 * hour), windows: ['Weekly'], note: 'Launch', url: 'https://example.com/post' }] }, { ...contracts[1], resets: 0 }] } }
  assert.match(text(x.page()), /Pro · 2 manual resets/)
  assert.doesNotMatch(text(x.page()), /0 manual/)
  assert.equal(text(x.page()).match(/Announced reset/g).length, 1)
})
test('an open contract says what its allowance is worth', () => {
  for (const [locale, wanted] of [['en', /Weekly: 100% ≈ \$200 \/ 20M tokens.*left ≈ \$140 \/ 14M tokens.*Measured: 10pt/], ['ja', /5時間枠で使える量を測定中.*週間枠 100% ≈ \$200/]]) {
    const { Worth, forecast } = load(locale, { host: { state: {} }, useQuery: () => ({ data: { samples: [[0, 80, 100], [3600, 70, 100]].map(([at, week, five]) => ({ at, rows: [['openai-codex', 'Weekly', week, null], ['openai-codex', 'Session', five, null]] })),
      spend: { since: 0, rows: [{ from: 0, to: 3600, provider: 'openai-codex', input: 1e6, output: 0, read: 1e6, write: 0, usd: 20 }] } } }) })
    assert.match(text(Worth({ p: forecast(contracts[0], now, {}), owns: () => true })), wanted)
  }
})
test('errors and old readings stay visible with their age', () => {
  const x = app()
  x.snapshot = { data: { contracts: [{ ...contracts[0], error: 'auth' }, { ...contracts[1], fetched: iso(-3600000) }] } }
  assert.match(text(x.page()), /Check sign-in · Read /)
  assert.ok(nodes(x.bar()).some(n => n.props.className === 'sPool old'))
  x.snapshot = { data: { contracts: [{ ...contracts[1], fetched: iso(9 * 3600000) }] } }
  assert.match(text(x.page()), /Read /) // read while the clock was wrong
  x.snapshot = { data: { contracts: [make('mine', [], { error: 'key', fetched: null })], problems: ['contracts[1]: no'] } }
  assert.match(text(x.page()), /Setting not used: contracts\[1\]: no.*Key not set/)
  x.snapshot = { error: new Error('x') }; assert.match(text(x.page()), /Could not read/)
  x.snapshot = { data: { contracts: [], refreshing: true } }; assert.match(text(x.bar()), /Reading/)
})
test('the chat is asked through its owner, not the null connection', async () => {
  const x = app(); x.answer = { model: opus, provider: claude, profile_name: 'default', system_prompt: 'not cached' }
  x.strip()
  assert.deepEqual(await x.asked.chat.queryFn(), { model: opus, provider: claude, profile: 'default' })
  assert.deepEqual(x.calls, [['session.info', { session_id: 's' }]])
  assert.match(text(x.bar()), /Claude\s+5h\s+.*55%\s+2h1m\s+wk\s+.*94%\s+3d14h/)
})
test('a contract is resolved by provider or rule, and never guessed', () => {
  const x = app(), pick = (provider, model, rules, profile = 'default') => x.api.chatContract(contracts, { state: 'ready', profile, provider, model }, rules)
  const rules = '*/team-go/* = opencode-go\nexternal/*gemini* = agy:Gemini\nbroken line'
  assert.equal(pick('openai-codex', 'gpt').rows[0].id, 'openai-codex')
  assert.deepEqual(pick('litellm', 'litellm/team-go/DeepSeek').rows, [])
  assert.equal(pick('litellm', 'litellm/team-go/DeepSeek', rules).rows[0].id, 'opencode-go')
  assert.equal(pick('litellm', 'litellm/team-go/Hy4-free', rules).free, true)
  assert.equal(pick('harness', 'gemini-4', rules, 'external').rows[0].id, 'agy:Gemini')
  assert.equal(pick('agy', 'x').many, true)
  assert.deepEqual(x.api.chatContract([make('x', [], { provider: '' })], { state: 'ready', profile: 'default', provider: '', model: 'm' }).rows, [])
  assert.equal(pick('litellm', 'a.b', 'default/litellm/a?b = openai-codex').rows.length, 0) // only * is special
})
test('a hidden login of the same provider keeps the chat undecided', () => {
  const x = app(), one = { ...contracts[0], id: 'openai-codex:b', logins: 2 }, pick = (pool, rules) => x.api.chatContract(pool, { state: 'ready', profile: 'default', provider: 'openai-codex', model: 'm' }, rules)
  assert.deepEqual(pick([one]), { rows: [], many: true })
  assert.equal(pick([one], '* = openai-codex:b').rows[0], one)
  assert.equal(pick([{ ...one, logins: 1 }]).rows.length, 1)
})
test('only the edited rate is saved', () => {
  const { Rates } = load(), saved = []
  const input = nodes(Rates({ rules: [{ key: 'days:Monthly', type: 'period', label: 'Monthly', max: 366 }], values: { 'Session>Weekly': 40 }, save: v => saved.push(v) })).find(n => n.props.type === 'number')
  input.props.onChange({ target: { value: '30' } })
  assert.deepEqual(saved, [{ 'days:Monthly': '30' }])
})
test('strip modes and reasons', () => {
  const x = app(), set = v => x.data.set('strip', v)
  set({ mode: 'pinned', pin: 'opencode-go' }); assert.match(text(x.bar()), /opencode-go/)
  set({ mode: 'multiple', excluded: ['openai-codex'] }); assert.match(text(x.bar()), /Claude.*\+1/)
  set({ mode: 'off' }); assert.equal(x.strip(), null)
  set({ chats: { [JSON.stringify(['gateway-1', 'default', 's'])]: 'openai-codex' } }); assert.match(text(x.bar()), /openai-codex/)
  set({}); x.chat = { data: { model: '', provider: '' } }; assert.match(text(x.bar()), /No model selected/)
  assert.equal(text(x.api.StripGauge({ w: x.api.forecast(make('q', [{ label: 'Weekly', remaining: 100, reset: null }]), now, {}).rows[0], now })).includes('No time yet'), true)
  x.chat = { error: new Error('x') }; assert.match(text(x.bar()), /Could not read the model/)
  x.chat = { data: { model: 'm', provider: 'nobody' } }; assert.match(text(x.bar()), /No subscription found/)
})
test('a new chat uses the default provider or the only one offering the model', () => {
  const { draftProvider } = load(), options = { model: 'a', provider: 'p', offers: [['p', ['a', 'c']], ['q', ['b', 'c']]] }
  assert.deepEqual(['a', 'b', 'c', 'd'].map(m => draftProvider(options, m)), ['p', 'q', '', ''])
})
test('history: spend, refills and gaps', zone('Asia/Tokyo', () => {
  const { quotaTrail } = load(), end = Date.parse('2026-12-22T12:10:00Z') / 1000, at = n => end - n * 3600
  const one = (n, left, reset) => ({ at: at(n), rows: [['c', 'Session', left, reset]] })
  // 80 -> 30 spends 50; the refill leaves 30 unused and 10 is already spent again.
  const x = quotaTrail([one(60, 5, null), one(9, 80, at(1.5)), one(2, 30, at(1.5)), one(1, 90, at(-4))], 2, end), s = x.series.get('c\nSession')
  assert.deepEqual([s.used, s.unused, s.low], [60, [30], 30])
  // Seven hours without a record are one straight piece; the refill is a step at its own time.
  assert.deepEqual(s.line, [[at(9), 80], [at(2), 30], [at(1.5), 30], [at(1.5), 100], [at(1), 90]])
  assert.deepEqual([x.hours[19], x.hours[20], x.hours.reduce((a, b) => a + b)], [50, 10, 60])
  assert.equal(quotaTrail([one(2, 30, at(-9)), one(1, 40, at(-9))], 2, end).series.get('c\nSession').used, 0)
}))
test('history lines end at the live balance, or at the last record in brackets', () => {
  const x = app(), codex = contracts[0], week = codex.windows.find(w => w.label === 'Weekly')
  x.data.set('trail', true)
  x.history = { data: { samples: [{ at: now / 1000 - 7200, rows: [[codex.id, 'Weekly', 97, null]] }] } }
  const values = () => nodes(x.page()).filter(n => n.props.className === 'qtrailRow').map(n => text(n.children[2]))
  assert.ok(values().includes(x.api.percent1(week.remaining)))
  x.snapshot = { data: { contracts: [{ ...codex, windows: codex.windows.map(w => ({ ...w, remaining: null })) }] } }
  assert.deepEqual(values(), ['(97.0%)'])
  assert.ok(!nodes(x.page()).some(n => n.props.type === 'range' && n.props['aria-label'] === 'Point in time'))
})
test('a time that cannot be read is a dash', () => assert.equal(load().timeOf(NaN), '—'))
test('plugin.js is the built source', async () => {
  const { readFileSync } = await import('node:fs'), { assemble } = await import('../desktop/build.mjs')
  assert.equal(readFileSync(new URL('../desktop/plugin.js', import.meta.url), 'utf8'), assemble())
})
