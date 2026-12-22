// Status bar: which contract the focused chat spends, and what is left of it.
// host.state.connectionId is null on current Desktops even while a remote gateway
// is active, so the chat's owner alone names the route. Never gate on the former.
async function chatRequest(owner, method, params) {
  if (owner?.connectionId && host.profileRoutes && host.requestProfile) {
    try {
      const route = (await host.profileRoutes(owner.connectionId)).find(r => r.connectionId === owner.connectionId && r.profile === owner.profile)
      if (route) return await host.requestProfile(route, method, params)
    } catch (e) {
      // A session id exists on one gateway only, so asking the window's own socket is safe.
      // Model lists differ by profile and must not fall back.
      if (!params.session_id) throw e
    }
  }
  return owner && !params.session_id ? null : host.request(method, params)
}
const plain = v => typeof v === 'string' ? v.trim() : ''
// A chat with no session yet: name the provider when it is the default or the only one offering the model.
function draftProvider(options, model) {
  if (!options || !model) return ''
  if (options.model === model && options.provider) return options.provider
  const owners = options.offers.filter(([, models]) => models.includes(model))
  return owners.length === 1 ? owners[0][0] : ''
}
function useFocus() {
  const s = host.state, owner = useValue(s.focusedSessionOwner), shown = useValue(s.profile)
  const main = useValue(s.activeSessionId), focused = useValue(s.focusedSessionId), stored = useValue(s.focusedStoredSessionId)
  const slug = plain(useValue(s.model)), session = focused || stored || '', draft = !session
  const source = owner?.connectionId || '', profile = owner?.profile || shown || 'default'
  // Keep only the identity; session.info also carries prompts and tool lists.
  const info = useQuery({ queryKey: [id, 'chat', source, profile, session], enabled: !draft, retry: 1, staleTime: 15000, refetchInterval: 60000, gcTime: 300000,
    queryFn: async () => {
      const r = await chatRequest(owner, 'session.info', { session_id: session })
      return { model: plain(r?.model), provider: plain(r?.provider), profile: plain(r?.profile_name) }
    } })
  const options = useQuery({ queryKey: [id, 'models', source, profile], enabled: draft && !!slug, retry: 1, staleTime: 300000,
    queryFn: async () => {
      const r = await chatRequest(owner, 'model.options', {})
      return { model: plain(r?.model), provider: plain(r?.provider), offers: (r?.providers || []).filter(p => p.authenticated !== false)
        .map(p => [p.slug, (p.models || []).map(m => typeof m === 'string' ? m : m?.id)]) }
    } })
  // A model switch reaches us as the picker's slug (main chat) or a gateway event (any tile).
  const picked = main && main === focused ? slug : ''
  useEffect(() => { if (info.data && picked && picked !== info.data.model) info.refetch() }, [picked])
  useEffect(() => {
    if (draft || !host.onEvent) return
    return host.onEvent('session.info', e => {
      if (e.session_id !== session || (e.connectionId && source && e.connectionId !== source)) return
      const p = e.payload
      if ((p?.model && p.model !== info.data?.model) || (p?.provider && p.provider !== info.data?.provider)) info.refetch()
    })
  }, [draft, session, source, info.data, info.refetch])
  const found = draft ? { model: slug, provider: draftProvider(options.data, slug) } : info.data || {}
  const read = draft ? options : info, who = (!owner && found.profile) || profile
  const base = { profile: who, model: found.model || '', provider: found.provider || '', draft, chatKey: draft ? null : JSON.stringify([source, who, stored || focused]) }
  if (!base.model) return { ...base, state: read.error ? 'error' : read.isLoading || (!draft && !info.data) ? 'loading' : 'none' }
  if (!base.provider && (read.isLoading || read.error)) return { ...base, state: read.error ? 'error' : 'loading' }
  return { ...base, state: 'ready' }
}

// User rules for proxies and wrapped CLIs, one per line: `pattern = contract`. The pattern is
// matched against profile/provider/model, `*` matches anything, and the first match wins.
function routeRules(source) {
  return String(source || '').split('\n').map(line => line.split('=').map(x => x.trim())).filter(x => x.length === 2 && x[0] && x[1])
    .map(([pattern, to]) => [new RegExp('^' + pattern.split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i'), to])
}
// Two candidates are never guessed between: the user writes a rule or picks one instead.
// A contract whose id is the provider's own name is the login Hermes is using, so it wins.
function chatContract(pool, focus, rules) {
  if (focus.state !== 'ready') return { rows: [] }
  const route = [focus.profile, focus.provider, focus.model].join('/'), to = routeRules(rules).find(([pattern]) => pattern.test(route))?.[1] || focus.provider
  if (to === 'opencode-go' && /[-:]free$/i.test(focus.model)) return { rows: [], free: true }
  if (!to) return { rows: [] }
  const exact = pool.filter(p => p.id === to), rows = exact.length ? exact : pool.filter(p => p.provider === to)
  // One listed contract may still have a sibling login that is hidden or was never read.
  const many = rows.length > 1 || (!exact.length && rows[0]?.logins > 1)
  return { rows: many ? [] : rows, many }
}
function choose(pool, focus, strip) {
  if (strip.mode === 'multiple') return { rows: pool.filter(p => !strip.excluded?.includes(p.id)) }
  if (strip.mode === 'pinned') return { rows: pool.filter(p => p.id === strip.pin) }
  const bound = focus.chatKey && strip.chats?.[focus.chatKey]
  return bound ? { rows: pool.filter(p => p.id === bound), bound: true } : chatContract(pool, focus, strip.rules)
}

function StripSettings({ prefs, look, contracts }) {
  const focus = useFocus(), strip = prefs.get('strip', {}), mode = strip.mode || 'auto', update = changes => prefs.set('strip', { ...prefs.get('strip', {}), ...changes })
  const items = (value, empty) => [['', empty], ...contracts.map(p => [p.id, look.name(p)]), ...(value && !contracts.some(p => p.id === value) ? [[value, t('missing')]] : [])]
  const auto = chatContract(contracts, focus, strip.rules).rows[0], bound = focus.chatKey && strip.chats?.[focus.chatKey] || ''
  const bind = value => { const chats = { ...strip.chats }; if (value) chats[focus.chatKey] = value; else delete chats[focus.chatKey]; update({ chats }) }
  return h('div', null,
    h('div', { className: 'row' }, select(t('strip'), mode, ['auto', 'pinned', 'multiple', 'off'].map(k => [k, t('mode_' + k)]), mode => update({ mode })),
      mode === 'auto' && focus.chatKey && select(t('thisChat'), bound, items(bound, t('mode_auto') + (auto ? ` (${look.name(auto)})` : '')), bind),
      mode === 'pinned' && select(t('pinned'), strip.pin || '', items(strip.pin, t('pick')), pin => update({ pin })),
      mode === 'multiple' && contracts.map(p => h('label', { key: p.id }, h('input', { type: 'checkbox', checked: !strip.excluded?.includes(p.id), onChange: e => {
        const rest = (strip.excluded || []).filter(k => k !== p.id)
        update({ excluded: e.target.checked ? rest : [...rest, p.id] })
      } }), look.name(p)))),
    h('details', { className: 'qroutes' }, h('summary', null, t('rules')), small(t('rulesHelp')),
      h('textarea', { 'aria-label': t('rules'), spellCheck: false, rows: 4, placeholder: '*/litellm/team-codex/* = openai-codex', value: strip.rules || '', onChange: e => update({ rules: e.target.value }) }),
      small(t('rulesIds', contracts.map(p => p.id).join(', '))), focus.state === 'ready' && small(t('rulesNow', [focus.profile, focus.provider, focus.model].join('/')))),
    mode === 'auto' && small(t('stripHelp')))
}

const stripCss = `
.qls{--pool:light-dark(oklch(from color-mix(in oklch,var(--ui-green) 72%,var(--ui-blue)) .58 min(c,.12) h),oklch(from color-mix(in oklch,var(--ui-green) 72%,var(--ui-blue)) calc(l + .15) c h));--loss:var(--ui-orange);--blocked:oklch(from color-mix(in srgb,CanvasText 55%,Canvas) calc(l - .12) c h);--empty:color-mix(in srgb,currentColor 11%,transparent);display:inline-flex;align-items:center;gap:10px;min-width:0;height:100%;padding:0 6px;overflow:hidden;border:0;background:transparent;color:inherit;font-size:11px;font-variant-numeric:tabular-nums;white-space:nowrap;cursor:pointer}
.qls:is(:hover,[data-state=open]){background:var(--chrome-action-hover)}
.qls span{display:inline-flex;align-items:center;gap:4px;min-width:0}.qls .sName{display:block;overflow:hidden;text-overflow:ellipsis;font-weight:600;color:var(--ui-text-secondary)}
.qls .sPool{gap:8px}.qls .old{opacity:.5}
.qls .sBar{position:relative;display:flex;gap:0;flex:none;width:60px;height:12px;border-radius:3px;overflow:hidden;background:var(--empty)}
.qls .sBar i{flex:none;height:100%}.qls .sFill{background:var(--pool);opacity:.9}.qls .sBlocked{background:var(--blocked)}
.qls .sWaste{background:repeating-linear-gradient(120deg,var(--loss) 0 4px,transparent 4px 7px)}
.qls .sPace{position:absolute;top:0;width:3px;transform:translateX(-50%);background:var(--pace,CanvasText);box-shadow:0 0 0 1px Canvas}
.qls b{color:var(--foreground,CanvasText);font-weight:650}
.qlt.qlsPop{height:auto;max-height:min(70vh,560px);width:100%}.qlt.qlsPop .qpanel{grid-template-columns:minmax(0,1fr) auto}.qlt.qlsPop .qpanel:first-of-type{border-top:0}.qlt.qlsPop .qpanel:hover{background:none}`

function StripGauge({ w, now, narrow }) {
  const { fill, blocked } = split(w), lost = w.loss > 1e-7 ? w.loss : 0
  const seg = (className, width) => width > 1e-7 && h('i', { className, style: { width: width + '%' } })
  const label = w.kind === 'short' ? t('shortUnit') : w.kind === 'week' ? t('stripWeek') : w.label === 'Monthly' ? t('stripMonth') : w.label.replace(/ \(monthly\)$/i, '')
  return h('span', null, !narrow && label,
    h('span', { className: 'sBar' }, w.left != null && seg('sFill', fill), w.left != null && seg('sBlocked', blocked), seg('sWaste', lost),
      w.left != null && w.pace != null && h('i', { className: 'sPace', style: { left: `clamp(2px,${w.pace}%,100% - 2px)` } })),
    h('b', null, w.left == null ? balance(w) : percent0(w.left)), countdown(w, now, true).replace(/(\d[dh]) /, '$1'))
}
// Say why there is no gauge; a bare dash cannot be told from a broken lookup.
function stripReason(focus, choice, q, mode) {
  if (q.error && !q.data) return 'readFailedShort'
  if (!q.data || (q.data.refreshing && !q.data.contracts.length)) return 'loading'
  if (mode === 'pinned') return 'pick'
  if (mode === 'multiple') return 'noneShown'
  if (choice.bound) return 'missing'
  if (focus.state !== 'ready') return { loading: 'modelLoading', error: 'modelError', none: 'modelNone' }[focus.state]
  return choice.free ? 'freeModel' : choice.many ? 'several' : 'unknownContract'
}
function StripLive({ storage, prefs, strip }) {
  const focus = useFocus(), viewport = useValue(host.state.viewport), look = lookOf(prefs), q = useSnapshot()
  const [now, tick] = useState(Date.now), [open, setOpen] = useState(false)
  const pool = ordered(q.data?.contracts || [], prefs.list('order')), mode = strip.mode || 'auto', multi = mode === 'multiple', choice = choose(pool, focus, strip)
  const rows = choice.rows.map(p => ({ p, name: look.name(p), status: statusOf(p, now, q.error), windows: forecast(p, now, ratesFor(prefs, p), strictOf(prefs)).rows.sort((a, b) => Number(b.kind === 'short') - Number(a.kind === 'short')) }))
  // Tick every second only while a visible countdown shows seconds (< 1h); otherwise every 15s.
  const pause = rows.some(r => r.windows.some(w => w.at > now && w.at - now < 3600000)) ? 1000 : 15000
  useEffect(() => { const timer = setInterval(() => tick(Date.now()), pause); return () => clearInterval(timer) }, [pause])
  const narrow = viewport.narrow || viewport.width < 800, limit = narrow ? 1 : viewport.width < 1200 ? 2 : 3
  const empty = !rows.length && t(stripReason(focus, choice, q, mode))
  const basis = mode !== 'auto' ? t('mode_' + mode) : [focus.profile, focus.provider, focus.model].filter(Boolean).join(' · ')
  const title = [basis, empty, ...rows.map(r => [[r.name, r.p.plan].filter(Boolean).join(' '), r.status, ...r.windows.map(w => info(w, now))].filter(Boolean).join('\n'))].filter(Boolean).join('\n')
  return h(Popover, { open, onOpenChange: setOpen }, h('style', null, stripCss),
    h(PopoverTrigger, { asChild: true }, h('button', { type: 'button', className: 'qls', title, 'aria-label': 'Limit Timer\n' + title, style: { ...look.style(), maxWidth: narrow ? '48vw' : '46vw' } },
      empty || rows.slice(0, multi ? limit : 1).map(r => h('span', { key: r.p.id, className: 'sPool' + (r.status ? ' old' : ''), style: look.style(r.p) },
        h('span', { className: 'sName', style: { maxWidth: narrow ? '5em' : '11em' } }, r.name),
        r.windows.length ? r.windows.slice(0, multi ? 1 : limit).map((w, i) => h(StripGauge, { key: i, w, now, narrow })) : t('noBalance'))),
      multi && rows.length > limit ? '+' + (rows.length - limit) : null)),
    h(PopoverContent, { align: 'end', side: 'top', style: { width: 'min(460px,94vw)' } }, h('div', { className: 'qlt qlsPop' }, h('style', null, css),
      h('div', { className: 'quotas', style: look.style() },
        h('div', { className: 'row apart' }, h('strong', null, basis), button(t('openPage'), () => { setOpen(false); host.navigate(path) })),
        empty && note(empty),
        rows.map(r => h('section', { key: r.p.id, className: 'qpanel', style: look.style(r.p) },
          h('div', null, h('strong', null, r.name), small([r.p.plan, r.status].filter(Boolean).join(' · '))),
          h('div', null, r.windows.filter(w => w.kind === 'short').map((w, i) => h(Burst, { key: i, w, now }))),
          h('div', { className: 'qwide' }, r.windows.filter(w => w.kind !== 'short').map((w, i) => h(QuotaLine, { key: i, w, now }))))),
        h('details', { className: 'qtools' }, h('summary', null, t('changeContract')), h(StripSettings, { prefs, look, contracts: pool }))))))
}
function Strip({ storage }) {
  usePluginI18n(id)
  const prefs = usePrefs(storage), strip = prefs.get('strip', {})
  return strip.mode === 'off' ? null : h(StripLive, { storage, prefs, strip })
}
