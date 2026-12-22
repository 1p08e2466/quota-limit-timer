// The page: every contract, one row each.
const rpc = 'plugin.quota-limit-timer.'
const STALE = 600000

// Preferences are shared by the page and the chat strip, which must follow each other at once.
const listeners = new Set()
function usePrefs(storage) {
  const [, redraw] = useState(0)
  useEffect(() => {
    const notify = () => redraw(n => n + 1)
    listeners.add(notify)
    return () => listeners.delete(notify)
  }, [])
  const get = (key, fallback) => storage.get(key, fallback) ?? fallback
  return { get, list: key => { const v = get(key, []); return Array.isArray(v) ? v : [] }, set(key, value) { storage.set(key, value); listeners.forEach(notify => notify()) } }
}
function useGateway() {
  const connection = useValue(host.state.connectionId), profile = useValue(host.state.gatewayProfile || host.state.profile)
  return JSON.stringify([connection ?? null, profile ?? null])
}
// `force` is a ref: set it before refetch() to skip the server's one-minute cache.
function useSnapshot(force) {
  return useQuery({ queryKey: [id, useGateway(), 'snapshot'], queryFn: () => {
    const refresh = force?.current === true
    if (force) force.current = false
    return host.request(rpc + 'snapshot', { refresh })
  }, retry: false, staleTime: 60000, refetchOnWindowFocus: false, refetchInterval: query => query.state?.data?.refreshing ? 1500 : 120000 })
}

const hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : ''
const colorKeys = ['pool', 'pace', 'loss', 'blocked']
const sizes = { ring: [40, 60, 48], bar: [28, 44, 32] }
const presets = {
  theme: {},
  sea: { pool: '#45b8db', pace: '#efcb55', loss: '#ec7949', blocked: '#68758a' },
  forest: { pool: '#60c393', pace: '#ac8dea', loss: '#dd8742', blocked: '#65716d' }
}
function lookOf(prefs) {
  const saved = prefs.get('look', {}), base = {}
  for (const [key, [min, max]] of Object.entries(sizes)) if (saved[key] >= min && saved[key] <= max) base['--' + key] = saved[key] + 'px'
  for (const key of colorKeys) if (hex(saved[key])) base['--' + key] = saved[key]
  return {
    saved,
    name: p => String(saved.names?.[p.id] || '').trim() || p.name,
    style: p => p && hex(saved.colors?.[p.id]) ? { ...base, '--pool': saved.colors[p.id] } : base
  }
}
const strictOf = prefs => prefs.get('deadline', '') === 'strict'
const ratesFor = (prefs, p) => rateValues(p, prefs.get('rates', {})[p.id])

function ordered(pool, order) {
  const place = p => { const i = order.indexOf(p.id); return i < 0 ? order.length : i }
  return [...pool].sort((a, b) => place(a) - place(b))
}
function moved(pool, order, key, delta) {
  const ids = ordered(pool, order).map(p => p.id), i = ids.indexOf(key)
  if (i < 0 || !ids[i + delta]) return order
  const next = [...new Set([...order, ...ids])], a = next.indexOf(ids[i]), b = next.indexOf(ids[i + delta])
  ;[next[a], next[b]] = [next[b], next[a]]
  return next
}
// A contract with several long windows is ranked by its top bar only; unknown balances go last.
function sorted(services, { by, desc } = {}) {
  if (by !== 'short' && by !== 'long') return services
  const value = p => p.rows.find(w => (w.kind === 'short') === (by === 'short'))?.left ?? null
  return [...services].sort((a, b) => {
    const x = value(a), y = value(b)
    return x == null || y == null ? Number(x == null) - Number(y == null) : desc ? y - x : x - y
  })
}
// Why a shown balance may be out of date. Contributed readings may be polled less often.
function statusOf(p, now, failed) {
  const age = now - Date.parse(p.fetched), limit = p.source ? STALE * 2.5 : STALE
  if (p.error) return [t('error_' + p.error), p.fetched && t('readAt', timeOf(Date.parse(p.fetched)))].filter(Boolean).join(' · ')
  return failed || !(age > -300000 && age < limit) ? t('readAt', timeOf(Date.parse(p.fetched))) : ''
}

function LookSettings({ prefs, look, contracts }) {
  const set = changes => prefs.set('look', { ...look.saved, ...changes }), put = (key, pid, value) => set({ [key]: { ...look.saved[key], [pid]: value } })
  const picker = (label, value, change, key = 'pool') => h('span', { className: 'qswatch', style: { background: hex(value) || `var(--${key},CanvasText)` } },
    h('input', { type: 'color', 'aria-label': label, title: label, value: hex(value) || presets.sea[key], onChange: e => change(e.target.value) }))
  return h('details', { className: 'qtools qlook' }, h('summary', null, t('lookTitle')),
    h('div', { className: 'row' }, Object.entries(presets).map(([key, palette]) =>
      h(Button, { key, size: 'sm', variant: 'outline', onClick: () => set(Object.fromEntries(colorKeys.map(k => [k, palette[k] || '']))) }, t('preset_' + key))),
      button(t('lookReset'), () => prefs.set('look', { names: look.saved.names || {} }))),
    h('div', { className: 'row' }, colorKeys.map(key => h('label', { key }, picker(t('color_' + key), look.saved[key], v => set({ [key]: v }), key), t('color_' + key)))),
    h('div', { className: 'row' }, Object.entries(sizes).map(([key, [min, max, usual]]) => h('label', { key }, t('size_' + key),
      h('input', { type: 'range', 'aria-label': t('size_' + key), min, max, value: look.saved[key] ?? usual, onChange: e => set({ [key]: +e.target.value }) }), `${look.saved[key] ?? usual}px`))),
    h('div', { className: 'row' }, select(t('markTitle'), strictOf(prefs) ? 'strict' : 'usual', ['usual', 'strict'].map(k => [k, t('mark_' + k)]), v => prefs.set('deadline', v))), small(t(strictOf(prefs) ? 'markHelp_strict' : 'markHelp_usual')),
    small(t('lookHelp')),
    contracts.map(p => h('div', { key: p.id, className: 'row' }, h('span', null, p.name),
      h('input', { type: 'text', 'aria-label': t('nameOf', p.name), placeholder: t('displayName'), maxLength: 48, value: look.saved.names?.[p.id] ?? '', onChange: e => put('names', p.id, e.target.value) }),
      picker(t('colorOf', p.name), hex(look.saved.colors?.[p.id]) || look.saved.pool, v => put('colors', p.id, v)),
      button(t('sharedColor'), () => put('colors', p.id, ''), !look.saved.colors?.[p.id]))),
    h(StripSettings, { prefs, look, contracts }))
}

function Page({ storage }) {
  usePluginI18n(id)
  const prefs = usePrefs(storage), look = lookOf(prefs), order = prefs.list('order'), hidden = prefs.list('hidden')
  const [now, tick] = useState(Date.now), [arranging, arrange] = useState(false), force = useRef(false), expired = useRef('')
  useEffect(() => { const timer = setInterval(() => tick(Date.now()), 1000); return () => clearInterval(timer) }, [])
  const q = useSnapshot(force), gateway = useGateway(), busy = q.isFetching || q.data?.refreshing === true
  const refresh = () => { force.current = true; q.refetch() }
  const all = ordered(q.data?.contracts || [], order), visible = all.filter(p => !hidden.includes(p.id))
  const services = visible.map(p => forecast(p, now, ratesFor(prefs, p), strictOf(prefs)))
  const sort = prefs.get('sort', {}), trail = prefs.get('trail', false) === true
  // Fewest first, then most first, then back to the saved manual order.
  const cycle = by => prefs.set('sort', sort.by !== by ? { by, desc: false } : sort.desc ? {} : { by, desc: true })
  // Re-read once when a window passes its reset; a service that lags must not cause a loop.
  const due = services.filter(p => !p.source).flatMap(p => p.rows).filter(w => w.at <= now).map(w => w.at).sort().join(',')
  useEffect(() => { if (due && !busy && expired.current !== gateway + due) { expired.current = gateway + due; q.refetch() } }, [due, gateway, busy])
  return h('div', { className: 'qlt' }, h('style', null, css), h('main', null, h('section', { className: 'quotas', style: look.style() },
    h('div', { className: 'row apart qcontrols' }, h('h1', null, 'Limit Timer'),
      h('div', { className: 'row' }, button(t(arranging ? 'arrangeDone' : 'arrange'), () => arrange(v => !v), !arranging && all.length < 2),
        !arranging && ['short', 'long'].map(by => {
          const on = sort.by === by, title = t('sortBy', t('sort_' + by), t(on ? sort.desc ? 'mostFirst' : 'fewestFirst' : 'manualOrder'))
          return tip(title, h('button', { type: 'button', className: 'pill', 'aria-pressed': on, 'aria-label': title, onClick: () => cycle(by) }, t('sort_' + by) + (on ? sort.desc ? ' ↓' : ' ↑' : ' ↕')), by)
        }),
        h('button', { type: 'button', className: 'pill', 'aria-pressed': trail, onClick: () => prefs.set('trail', !trail) }, t('trail')),
        q.dataUpdatedAt > 0 && small(t('checked', timeOf(q.dataUpdatedAt))), button(t(busy ? 'refreshing' : 'refresh'), refresh, busy))),
    trail && h(QuotaTrail, { prefs, services, look, now }),
    h(LookSettings, { prefs, look, contracts: all }),
    arranging && h('div', { className: 'qtools qarrange' },
      h('div', { className: 'row apart' }, small(t('arrangeHelp')), button(t('arrangeReset'), () => prefs.set('order', []), !order.length)),
      all.map((p, i) => h('div', { className: 'row apart', key: p.id }, h('span', null, `${i + 1}. ${look.name(p)}`), h('div', { className: 'row' }, [[-1, 'up'], [1, 'down']].map(([delta, word]) =>
        h(Button, { key: word, size: 'sm', variant: 'outline', 'aria-label': `${look.name(p)}: ${t(word)}`, disabled: !all[i + delta], onClick: () => prefs.set('order', moved(all, order, p.id, delta)) }, (delta < 0 ? '↑ ' : '↓ ') + t(word))))))),
    q.error && note(t(q.data ? 'readFailedOld' : 'readFailed')),
    q.data?.problems?.map(text => h('div', { key: text }, note(t('problem', text)))),
    !all.length && busy && small(t('loading')),
    q.data && !all.length && !busy && small(t('empty')),
    services.length > 0 && h('div', { className: 'qheaders' }, h('span', null, t('service')), tip(t('tip_headShort'), h('span', { className: 'help' }, t('headShort'))), h('div', null, tip(t('tip_headLong'), h('span', { className: 'help' }, t('headLong'))), tip(t('tip_headReset'), h('span', { className: 'help' }, t('headReset'))))),
    (arranging ? services : sorted(services, sort)).map(p => h(Service, { key: p.id, p, now, name: look.name(p), status: statusOf(p, now, q.error), style: look.style(p),
      owns: c => chatContract(all, { state: 'ready', ...c }, prefs.get('strip', {}).rules).rows[0]?.id === p.id,
      values: ratesFor(prefs, p), save: values => prefs.set('rates', { ...prefs.get('rates', {}), [p.id]: { ...prefs.get('rates', {})[p.id], ...values } }) })),
    services.length > 0 && h('div', { className: 'qkey' }, ['qfill', 'qmark', 'qtick', 'qdead', 'waste', 'blocked'].map(c => {
      const strict = c === 'qdead' && strictOf(prefs)
      return tip(t(strict ? 'markHelp_strict' : 'tip_' + c), h('span', { className: 'help' }, h('i', { className: c }), t(strict ? 'key_strict' : 'key_' + c)), c)
    })),
    all.length > 0 && h('details', { className: 'qtools' }, h('summary', null, t('shown', visible.length, all.length)),
      all.map(p => h('div', { className: 'row', key: p.id }, h('label', null, h('input', { type: 'checkbox', checked: !hidden.includes(p.id),
        onChange: () => prefs.set('hidden', hidden.includes(p.id) ? hidden.filter(k => k !== p.id) : [...hidden, p.id]) }), ' ', look.name(p)))), small(t('addHelp'))))))
}
