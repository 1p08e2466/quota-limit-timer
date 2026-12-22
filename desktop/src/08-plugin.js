export default {
  id, name: 'Quota Limit Timer',
  register(ctx) {
    ctx.i18n.register(bundles)
    t = (key, ...args) => ctx.i18n.t(key, ...args)
    ctx.register({ id: 'strip', area: STATUSBAR_AREAS.right, order: 75, render: () => h(Strip, { storage: ctx.storage }) })
    ctx.register({ id: 'page', area: ROUTES_AREA, data: { path }, render: () => h(Page, { storage: ctx.storage }) })
    ctx.register({ id: 'nav', area: SIDEBAR_NAV_AREA, data: { path, label: 'Limit Timer', codicon: 'dashboard' } })
  }
}
