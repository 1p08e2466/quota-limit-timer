import { Button, Popover, PopoverContent, PopoverTrigger, ROUTES_AREA, SIDEBAR_NAV_AREA, STATUSBAR_AREAS, Tip, host, usePluginI18n, useQuery, useValue } from '@hermes/plugin-sdk'
import { createElement as h, useEffect, useRef, useState } from 'react'

const id = 'quota-limit-timer', path = '/quota-limit-timer'
const bundles = {
  en: {
    locale: 'en-US',
    short: '5-hour', week: 'Weekly', month: 'Monthly', shortUnit: '5h', weekUnit: 'week',
    days: (d, hours) => `${d}d ${hours}h`, hours: (n, m) => `${n}h ${m}m`, minutes: (m, s) => `${m}m ${s}s`,
    due: 'Refreshing', full: 'Full', noTime: 'No time yet', times: n => `${n} left`,
    used: x => `Used ${x}`, even: x => `even pace ${x}`, evenUnknown: why => `even pace — (${why})`,
    checkPeriod: 'set the period', noReset: 'no reset time', behind: x => `${x} under pace`, ahead: x => `${x} over pace`, onPace: 'on pace',
    noRate: 'No conversion rate', lost: x => `Will expire unused: ${x}`, blocked: x => `Blocked by the longer window: ${x}`,
    usable: x => `usable ${x}`, left: (name, x) => `${name}: ${x} left`, assumed: 'The timer has not started: it runs from your first use. Estimates assume you start now',
    resetsAt: x => `Resets ${x}`, notStarted: 'Timer not started: it runs from your first use',
    announced: x => `Announced reset ${x}`, banked: n => `${n} manual reset${n === 1 ? '' : 's'}`, sourceLink: 'Source',
    tokens: x => `${x} tokens`, worthFull: (name, x) => `${name}: 100% ≈ ${x}`, worthLeft: x => `left ≈ ${x}`,
    worthWait: (name, n, all) => `${name}: measuring what 100% is worth (${n} of ${all}pt used)`, worthOutside: n => `${n}pt used outside Hermes left out`,
    worthBasis: (n, usd, input, output, read, write) => `Measured: ${n}pt = ${usd ? usd + ', ' : ''}input ${input}, output ${output}, cache read ${read}, cache write ${write}`,
    worthHelp: 'Tokens used through Hermes in the last 14 days. Dollars are the public API price of the same tokens, not a charge.',
    deadline: (n, hours) => `Use-up line: ${n} windows (${hours}h)`,
    wasteFrom: x => `Waste starts ${x} if unused`, markTitle: 'Deadline mark on the bar', mark_usual: 'Use-up line (rule of thumb)', mark_strict: 'Waste starts (strict)',
    markHelp_usual: 'A rule of thumb: how long the balance lasts at full speed. It does not look at refill times.', markHelp_strict: 'If you use nothing from now on, part of the balance starts to be lost when the reset timer reaches this mark. Assumes a refilled window can be used up at once.',
    refills: x => `Refills before the deadline (estimate): ${x}`, refill: (unit, n) => `${unit} ×${n}`,
    period: name => `${name} period (days)`, automatic: n => ` · automatic: ${n}`,
    rate: (from, to) => `${to} allowance spent by 100% of the ${from} window (%)`,
    ratesTitle: 'Conversion rates and periods', ratesHelp: 'If emptying the 5-hour window lowers the weekly one by 10 points, enter 10. Leave empty for no estimate.',
    ratesNote: 'Saved on this device. Estimates assume every window refills completely and can be used at once.', unset: 'Not set',
    details: 'Details ▾', rates: 'Rates ▾', close: 'Close ▴', detailsTitle: 'Breakdown and conversion rates', noBalance: 'No balance reported',
    now: 'Now', trailDays: n => `${n} days`, trailError: 'Could not read the history.', trailEmpty: 'No history yet. Hermes records one sample an hour.',
    trailUsed: n => `${n}pt used`, trailLow: x => `lowest ${x}`, trailUnused: x => `${x} unused at refill on average`,
    trailMost: 'Most used long window', trailLowest: 'Lowest balance', trailHours: 'Hours the 5-hour window is used',
    loading: 'Reading…', refresh: 'Refresh', refreshing: 'Reading…', checked: x => `Checked ${x}`, readAt: x => `Read ${x}`,
    error_auth: 'Check sign-in', error_network: 'Check the connection', error_rate_limited: 'Rate limited', error_format: 'Unexpected response', error_failed: 'Read failed', error_key: 'Key not set', error_account: 'Login not found',
    problem: x => `Setting not used: ${x}`, addHelp: 'To add a subscription, ask Hermes: “Use the skill quota-limit-timer:add-contract to add …”.',
    readFailed: 'Could not read any balance. Check that the Quota Limit Timer plugin is enabled in Hermes.', readFailedOld: 'Could not refresh. Showing the last reading.', readFailedShort: 'Balance unavailable',
    empty: 'No subscription to show. Sign in to a subscription in Hermes first.',
    lookTitle: 'Colours, sizes, names and status bar', lookReset: 'Reset colours and sizes', lookHelp: 'Saved automatically. Clear a name to restore the original.',
    preset_theme: 'Theme', preset_sea: 'Sea', preset_forest: 'Forest', color_pool: 'Balance', color_pace: 'Reset timer', color_loss: 'Expires unused', color_blocked: 'Blocked',
    size_ring: 'Ring', size_bar: 'Bar', displayName: 'Display name', nameOf: x => `Display name for ${x}`, colorOf: x => `Balance colour for ${x}`, sharedColor: 'Shared colour',
    arrange: 'Arrange', arrangeDone: 'Done', arrangeHelp: 'Saved automatically; the status bar follows.', arrangeReset: 'Default order', up: 'Up', down: 'Down',
    sort_short: '5h', sort_long: 'Long', sortBy: (what, how) => `Sort by ${what} (now: ${how})`, mostFirst: 'most first', fewestFirst: 'fewest first', manualOrder: 'your order',
    trail: 'History', service: 'Service', headShort: '5h · refills in', headLong: 'Long window / balance', headReset: 'Resets in', shown: (n, all) => `Shown subscriptions  ${n} / ${all}`,
    key_qfill: 'Balance', key_qmark: 'Reset timer', key_qtick: 'Shorter window refills', key_qdead: 'Use-up line', key_strict: 'Waste starts', key_waste: 'Expires unused', key_blocked: 'Blocked by the longer window',
    tip_qfill: 'What is left now.', tip_qmark: 'Time left until the reset. It moves left and resets at the left edge. If the balance reaches further right than this mark, you are using less than an even pace.',
    tip_qtick: 'When a shorter window, such as the 5-hour one, refills before the deadline.', tip_qdead: 'Roughly how long it takes to use up the balance. Once the reset timer is left of this line, some of it is likely to expire unused. Refill times are not considered.',
    tip_waste: 'What will probably be left over even if you use as much as you can from now on.', tip_blocked: 'Cannot be used, because the weekly or monthly balance is too low.',
    tip_pace: 'Even pace is what you would have used by now at a constant rate. Under pace: you are using less. Over pace: you are using more.',
    tip_headShort: 'Balance of the 5-hour window and the time until it refills. “Full” means its timer has not started yet.', tip_headLong: 'Balance of the weekly and monthly windows.', tip_headReset: 'Time until the window resets. What is left then is lost.',
    strip: 'Status bar', mode_auto: 'Automatic', mode_pinned: 'Pinned', mode_multiple: 'Several', mode_off: 'Off', thisChat: 'Subscription for this chat', pinned: 'Pinned subscription', pick: 'Pick a subscription',
    missing: 'Subscription not found', noneShown: 'No subscription selected', modelLoading: 'Reading the model…', modelError: 'Could not read the model', modelNone: 'No model selected',
    freeModel: 'Free model', several: 'Several subscriptions match', unknownContract: 'No subscription found', stripWeek: 'wk', stripMonth: 'mo',
    rules: 'Route rules', rulesHelp: 'For proxies and wrapped CLIs, one per line: profile/provider/model = id. * matches anything; the first match wins.',
    rulesIds: x => `Ids: ${x}`, rulesNow: x => `This chat: ${x}`, stripHelp: 'This only changes what is shown, not the account a chat uses.', openPage: 'Open Limit Timer', changeContract: 'Change the shown subscription'
  },
  ja: {
    locale: 'ja-JP',
    short: '5時間', week: '週間', month: '月間', shortUnit: '5h', weekUnit: '週間',
    days: (d, hours) => `${d}日 ${hours}時間`, hours: (n, m) => `${n}時間${m}分`, minutes: (m, s) => `${m}分${s}秒`,
    due: '更新待ち', full: '満枠', noTime: '時刻未定', times: n => `${n}回`,
    used: x => `消費 ${x}`, even: x => `均等 ${x}`, evenUnknown: why => `均等 —（${why}）`,
    checkPeriod: '期間を確認', noReset: '日時未提供', behind: x => `差 ${x} 遅れ`, ahead: x => `差 ${x} 先行`, onPace: '差 0.0pt',
    noRate: '換算率未設定', lost: x => `使い切れない分 ${x}`, blocked: x => `使用不可残量 ${x}`,
    usable: x => `使用可能 ${x}`, left: (name, x) => `${name} 残り ${x}`, assumed: 'タイマー未開始（使い始めると動きます）・今から使うと仮定',
    resetsAt: x => `${x} リセット`, notStarted: 'タイマー未開始・使い始めると動きます',
    announced: x => `予告リセット ${x}`, banked: n => `手動リセット${n}回`, sourceLink: '出典',
    tokens: x => `${x}トークン`, worthFull: (name, x) => `${name}枠 100% ≈ ${x}`, worthLeft: x => `残り ≈ ${x}`,
    worthWait: (name, n, all) => `${name}枠で使える量を測定中（${all}pt中 ${n}pt）`, worthOutside: n => `Hermes以外の消費 ${n}ptを除外`,
    worthBasis: (n, usd, input, output, read, write) => `実測 ${n}pt = ${usd ? usd + '・' : ''}入力 ${input}・出力 ${output}・キャッシュ読 ${read}・書 ${write}`,
    worthHelp: '過去14日にHermes経由で使ったトークンからの推定。金額は同じ量をAPIで使った場合の定価で、請求額ではありません。',
    deadline: (n, hours) => `消化ライン ${n}回 (${hours}h)`,
    wasteFrom: x => `失効開始 ${x}（使わない場合）`, markTitle: 'バーの期限の目印', mark_usual: '消化ライン（目安）', mark_strict: '失効開始（厳密）',
    markHelp_usual: '目安です。全開で使い続けたら何時間かかるかを示し、回復時刻は考えません。', markHelp_strict: '今から使わなかった場合、リセットタイマーがこの目印に届くと使い切れない分が出始めます。回復した枠はすぐ使い切れると仮定します。',
    refills: x => `期限までの自動回復（推定）${x}`, refill: (unit, n) => `${unit} ${n}回`,
    period: name => `${name} の期間（日）`, automatic: n => `・自動 ${n}日`,
    rate: (from, to) => `${from}枠 100% で消費できる${to}枠（%）`,
    ratesTitle: '換算率・期間の設定', ratesHelp: '例：5時間枠を使い切ると週間枠が10ポイント減る場合は 10。空欄では推定しません。',
    ratesNote: '端末内に自動保存。各枠はリセットで全回復し、直ちに消費可能と仮定した上限です。', unset: '未設定',
    details: '詳細 ▾', rates: '換算 ▾', close: '閉じる ▴', detailsTitle: '内訳と換算率', noBalance: '残量未提供',
    now: '現在', trailDays: n => `${n}日`, trailError: '残量の履歴を取得できません。', trailEmpty: 'まだ記録がありません。1時間ごとに自動で記録します。',
    trailUsed: n => `消費 ${n}pt`, trailLow: x => `最低 ${x}`, trailUnused: x => `使い残し 平均${x}`,
    trailMost: '最も使った長期枠', trailLowest: '最も減った残量', trailHours: '5時間枠を使う時間帯',
    loading: '読み込み中…', refresh: '更新', refreshing: '取得中…', checked: x => `確認 ${x}`, readAt: x => `${x} の値`,
    error_auth: '認証を確認', error_network: '接続を確認', error_rate_limited: '照会回数の制限中', error_format: '応答形式を確認', error_failed: '取得失敗', error_key: 'キー未設定', error_account: 'ログインが見つかりません',
    problem: x => `使えない設定：${x}`, addHelp: '契約を足すには、Hermesに「スキル quota-limit-timer:add-contract を使って、◯◯の残量を追加して」と頼んでください。',
    readFailed: '残量を取得できません。Hermes側でQuota Limit Timerプラグインが有効か確認してください。', readFailedOld: '更新できません。前回の値を表示しています。', readFailedShort: '残量を取得できません',
    empty: '表示できる契約がありません。先にHermesで契約にログインしてください。',
    lookTitle: '配色・サイズ・表示名・チャット下部', lookReset: '配色・サイズを戻す', lookHelp: '自動保存。表示名は空欄で元に戻ります。',
    preset_theme: 'テーマ', preset_sea: '海', preset_forest: '森', color_pool: '残量', color_pace: 'リセットタイマー', color_loss: '使い切れない分', color_blocked: '使用不可',
    size_ring: 'リング径', size_bar: 'バーの高さ', displayName: '表示名', nameOf: x => `${x} の表示名`, colorOf: x => `${x} の残量色`, sharedColor: '共通色',
    arrange: '並べ替え', arrangeDone: '並べ替え完了', arrangeHelp: '自動保存 · チャット下部にも反映', arrangeReset: '標準順に戻す', up: '上へ', down: '下へ',
    sort_short: '5h', sort_long: '長期', sortBy: (what, how) => `${what}の残量で並べ替え（現在：${how}）`, mostFirst: '多い順', fewestFirst: '少ない順', manualOrder: '手動の順',
    trail: '推移', service: 'サービス', headShort: '5h ・ 回復まで', headLong: '長期枠 / 残量', headReset: 'リセットまで', shown: (n, all) => `表示する契約　${n} / ${all}`,
    key_qfill: '残量', key_qmark: 'リセットタイマー', key_qtick: '下位リセット', key_qdead: '消化ライン', key_strict: '失効開始', key_waste: '使い切れない分', key_blocked: '使用不可残量',
    tip_qfill: '今残っている量です。', tip_qmark: 'リセットまでの残り時間です。左へ進み、左端でリセットされます。残量がこの線より右まであれば、均等なペースより使うのが遅れています。',
    tip_qtick: '期限までに、5時間枠などの短い枠が回復する時点です。', tip_qdead: '残りを使い切るのに必要な時間の目安です。リセットタイマーがこの線より左にあると、使い切れない分が出やすくなります。回復時刻は考えていません。',
    tip_waste: '今から使えるだけ使っても、期限までに余る見込みの量です。', tip_blocked: '週間枠や月間枠の残りが足りないため、使えない分です。',
    tip_pace: '均等は、期間中ずっと同じペースで使った場合の消費量です。遅れは使い足りず、先行は使いすぎの傾向です。',
    tip_headShort: '5時間枠の残量と、回復までの時間です。「満枠」は、タイマーがまだ動き始めていない状態です。', tip_headLong: '週間枠と月間枠の残量です。', tip_headReset: 'リセットまでの時間です。その時に残っている分は消えます。',
    strip: 'チャット下部', mode_auto: '自動', mode_pinned: '固定', mode_multiple: '複数', mode_off: '非表示', thisChat: 'このチャットの契約', pinned: '固定する契約', pick: '契約を選択',
    missing: '契約が見つかりません', noneShown: '表示する契約なし', modelLoading: 'モデルを確認中…', modelError: 'モデルを取得できません', modelNone: 'モデル未選択',
    freeModel: '無料モデル', several: '契約が複数あります', unknownContract: '契約を特定できません', stripWeek: '週', stripMonth: '月',
    rules: '経路の対応付け', rulesHelp: 'プロキシや外部CLI用。1行に1件、プロファイル/プロバイダー/モデル = 契約。* は任意の文字列、上の行が優先です。',
    rulesIds: x => `契約：${x}`, rulesNow: x => `このチャット：${x}`, stripHelp: '表示だけに効きます。使用するアカウントは変わりません。', openPage: 'Limit Timerを開く', changeContract: '表示する契約を変える'
  }
}
// Set once by register(); helpers outside components read the locale at call time.
let t = key => key
const formats = new Map()
function dated(at, options) {
  if (!Number.isFinite(at)) return '—'
  const locale = t('locale'), key = locale + JSON.stringify(options)
  if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(locale, options))
  return formats.get(key).format(at)
}
const dayOf = at => dated(at, { month: 'numeric', day: 'numeric' })
const timeOf = at => dated(at, { month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const small = text => h('div', { className: 'sub' }, text)
const note = text => h('div', { className: 'warn', role: 'alert' }, text)
const button = (text, onClick, disabled = false) => h(Button, { onClick, disabled, variant: 'outline', size: 'sm' }, text)
// Hermes' own tip opens after 0.2 s; the browser's `title` is much slower.
const tip = (label, node, key) => h(Tip, { label, key }, node)
// For what is hovered in passing: later, and in the colours of a panel instead of inverted ones.
const quiet = { delayDuration: 500, style: { '--foreground': 'var(--ui-bg-elevated,Canvas)', background: 'var(--ui-bg-elevated,Canvas)', color: 'var(--ui-text-secondary,CanvasText)', boxShadow: '0 0 0 1px var(--ui-stroke-secondary,GrayText)' } }
const select = (name, value, items, change) => h('label', null, name, h('select', { 'aria-label': name, value, onChange: e => change(e.target.value) },
  items.map(([key, label]) => h('option', { key, value: key }, label))))

// Colours come from the active Hermes theme; every rule is scoped to .qlt.
// On a light page --pool has a fixed lightness, 3 times the contrast of the empty track: hue alone is not visible on every screen.
const css = `
.qlt{height:100%;overflow:auto;container-type:inline-size;font-size:13px;line-height:1.55;overflow-wrap:anywhere;--line:var(--ui-stroke-secondary);--sub:var(--ui-text-secondary);--tint:color-mix(in srgb,var(--ui-accent) 9%,transparent);--tone:var(--ui-accent)}
.qlt main{max-width:1170px;margin:auto;padding:42px clamp(12px,3cqw,34px) 12px;-webkit-app-region:no-drag}
.qlt .row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.qlt .apart{justify-content:space-between}
.qlt h1{font-size:19px;font-weight:620;letter-spacing:-.6px;margin:0}
.qlt .sub,.qlt small{color:var(--sub);font-size:12px}
.qlt label{display:block;min-width:0}
.qlt select,.qlt input[type=text]{display:block;box-sizing:border-box;width:100%;color:inherit;background:transparent;border:1px solid var(--line);padding:7px 9px;font:inherit;border-radius:7px;margin:5px 0;appearance:auto}
.qlt option{background:Canvas;color:CanvasText}
.qlt input[type=checkbox]{accent-color:var(--ui-accent);appearance:auto;vertical-align:middle}
.qlt .warn{padding:9px 12px;background:var(--tint);border-left:3px solid var(--ui-accent);margin:9px 0}
.qlt strong{font-family:var(--digits);font-variant-numeric:tabular-nums}
.qlt [hidden]{display:none!important}
.qlt .quotas{--pool:light-dark(oklch(from color-mix(in oklch,var(--ui-green) 72%,var(--ui-blue)) .58 min(c,.12) h),oklch(from color-mix(in oklch,var(--ui-green) 72%,var(--ui-blue)) calc(l + .15) c h));--loss:var(--ui-orange);--blocked:oklch(from color-mix(in srgb,CanvasText 55%,Canvas) calc(l - .12) c h);--empty:color-mix(in srgb,currentColor 11%,transparent);font-variant-numeric:tabular-nums}
.qlt .qpanel,.qlt .qheaders{display:grid;grid-template-columns:clamp(120px,18cqw,190px) calc(var(--ring,48px) + 64px) minmax(0,1fr);align-items:center;gap:6px 12px}
.qlt .qpanel{border-top:1px solid var(--line);padding:9px 0}
.qlt .qpanel:hover{background:color-mix(in srgb,currentColor 3%,transparent)}
.qlt .qheaders{color:var(--sub);font-size:12px;margin:11px 0 5px}
.qlt .qheaders>div{display:flex;justify-content:space-between}
.qlt .serviceToggle{display:block;width:100%;padding:4px 0;text-align:left;cursor:pointer;color:inherit;background:transparent;border:0;font:inherit}
.qlt .serviceToggle strong{font-size:14px;line-height:1.25}
.qlt .serviceToggle:hover strong,.qlt .serviceToggle[aria-expanded=true] strong{color:var(--ui-accent)}
.qlt .qshort{display:flex;gap:6px;align-items:center;font-size:13px;font-weight:550}
.qlt .qring{width:var(--ring,48px);height:var(--ring,48px);flex:none;position:relative;display:grid;place-items:center;font-size:11px;font-weight:650}
.qlt .qring svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
.qlt .qline{display:grid;grid-template-columns:54px minmax(0,1fr) 105px;align-items:center;gap:8px;min-height:36px}
.qlt .qline+.qline{margin-top:5px}
.qlt .qline .qestimate{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:2px 12px;margin-top:-3px;color:var(--sub);font-size:11px;line-height:1.35}
.qlt .qestimate span{white-space:nowrap}
.qlt .qestimate strong{color:var(--loss);font-weight:550}
.qlt .qestimate b{color:var(--tone)}
.qlt .qarrange{padding:6px 0;border-bottom:1px solid var(--line)}
.qlt .qroutes textarea{box-sizing:border-box;width:100%;color:inherit;background:transparent;border:1px solid var(--line);border-radius:7px;padding:7px 9px;font:12px/1.5 ui-monospace,monospace}
.qlt .qline>span{font-size:12px;font-weight:550}
.qlt .qtime{text-align:right;white-space:nowrap;font-size:15px;line-height:1.2;font-weight:600}
.qlt .qbar{position:relative;height:var(--bar,32px);border-radius:5px;background:var(--empty);display:flex;align-items:stretch;isolation:isolate}
.qlt .qfill{background:var(--pool);border-radius:5px 0 0 5px}
.qlt .waste{background:repeating-linear-gradient(120deg,var(--loss) 0 5px,transparent 5px 9px),color-mix(in srgb,var(--loss) 22%,transparent)}
.qlt .qbar .blocked,.qlt .qkey i.blocked{background:var(--blocked)}
.qlt .qbar .qmark{position:absolute;top:0;bottom:0;width:7px;transform:translateX(-50%);box-shadow:0 0 0 1px Canvas;border-radius:2px;z-index:2}
.qlt .qmark{background:var(--pace,CanvasText)}
.qlt .qbar .qtick{position:absolute;top:3px;bottom:3px;width:1px;transform:translateX(-50%);background:color-mix(in srgb,CanvasText 28%,transparent);pointer-events:none;z-index:1}
.qlt .qbar .qdead{position:absolute;top:-1px;bottom:-1px;width:3px;transform:translateX(-50%);background:var(--loss);box-shadow:0 0 0 1px Canvas;border-radius:1.5px;pointer-events:none;z-index:2}
.qlt .qvalue{position:absolute;top:50%;right:6px;transform:translateY(-50%);font:700 16px/24px var(--digits,system-ui);letter-spacing:-.02em;color:CanvasText;background:color-mix(in srgb,Canvas 94%,transparent);border:1px solid color-mix(in srgb,CanvasText 14%,transparent);border-radius:5px;padding:0 8px;white-space:nowrap;z-index:3;box-shadow:0 1px 3px color-mix(in srgb,CanvasText 14%,transparent)}
.qlt .qkey{display:flex;gap:6px 14px;align-items:center;flex-wrap:wrap;font-size:12px;color:var(--sub);padding:10px 0;border-top:1px solid var(--line)}
.qlt .help{cursor:help}
.qlt .qkey i{display:inline-block;vertical-align:middle;width:16px;height:12px;border-radius:2px;margin-right:5px}
.qlt .qkey i.qmark{width:7px;height:15px}
.qlt .qkey i.qtick{width:2px;height:13px;background:color-mix(in srgb,CanvasText 42%,transparent);border-radius:0}
.qlt .qkey i.qdead{width:3px;height:15px;background:var(--loss)}
.qlt .qlook>.row{gap:6px 12px;margin:5px 0}
.qlt .qlook>.row>label{display:flex;align-items:center;gap:5px}
.qlt .qlook>.row>input[type=text]{flex:1 1 9em;min-width:0;max-width:16em;padding:4px 7px;margin:0}
.qlt .qswatch{display:inline-block;width:24px;height:22px;border-radius:5px;border:1px solid var(--line)}
.qlt .qswatch:focus-within{outline:2px solid var(--ui-accent)}
.qlt .qswatch input{opacity:0;width:100%;height:100%;cursor:pointer}
.qlt .qtools summary{display:block;font-weight:550;padding:8px 0}
.qlt .qtools summary:before{content:'＋  '}
.qlt .qtools[open] summary:before{content:'−  '}
.qlt .qextra{grid-column:1/-1;padding:6px 12px;background:var(--tint);border-radius:6px}
.qlt .qextra>div{margin:5px 0}
.qlt .rates input{font-size:15px;appearance:auto;box-sizing:border-box;width:90px;border:1px solid var(--line);padding:4px;color:inherit;background:transparent}
.qlt .rates label{margin:7px 0}
.qlt .qcontrols .sub{font-size:11px}
.qlt .qcontrols{gap:6px}
.qlt .qpanel .qshort>span{white-space:nowrap}
@container(max-width:710px){.qlt .qpanel{grid-template-columns:minmax(0,1fr) auto;gap:4px}.qlt .qheaders{display:none}.qlt .qpanel .qwide{grid-column:1/-1}.qlt .qring{width:var(--ring,42px);height:var(--ring,42px);font-size:10px}.qlt .qshort:before{content:'5h';color:var(--sub)}.qlt .qpanel{padding:6px 0}.qlt .qline{gap:5px;grid-template-columns:43px minmax(0,1fr) 92px}.qlt .qtime{font-size:13px}.qlt .qcontrols .sub{display:none}.qlt .qkey{gap:5px 9px}}
.qlt .pill{background:transparent;border:1px solid var(--line);color:var(--sub);border-radius:999px;padding:3px 10px;font:inherit;font-size:12px;cursor:pointer}
.qlt .pill[aria-pressed=true]{background:var(--tint);color:var(--tone);border-color:var(--tone);font-weight:600}
.qlt .qtrail{display:grid;gap:10px;padding:12px 0 14px;border-top:1px solid var(--line)}
.qlt .qtrailSum{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:10px 22px}
.qlt .qtrailSum>div{display:grid;align-content:start;min-width:0}
.qlt .qtrailSum strong{font-size:14px}
.qlt .qtrailHours{display:flex;align-items:flex-end;gap:2px;height:30px}
.qlt .qtrailHours i{flex:1;background:var(--pool);border-radius:1px}
.qlt .qtrailAxis{display:flex;justify-content:space-between}
.qlt .qtrailGroup{display:grid;grid-template-columns:clamp(90px,15cqw,160px) minmax(0,1fr);gap:4px 12px;align-items:center;border-top:1px solid var(--line);padding-top:7px}
.qlt .qtrailGroup>strong{font-size:13px;line-height:1.3}
.qlt .qtrailRow{display:grid;grid-template-columns:54px minmax(0,1fr) 56px clamp(150px,25cqw,250px);gap:8px;align-items:center;min-height:32px}
.qlt .qtrailRow>span{font-size:12px}
.qlt .qtrailRow>b{text-align:right;font-size:14px}
.qlt .qtrailRow .sub{font-size:11px}
.qlt .qtrailRow svg{display:block;width:100%;height:28px;overflow:visible;border-bottom:1px solid var(--line)}
.qlt .qtrailDates{margin-left:calc(clamp(90px,15cqw,160px) + 74px);margin-right:calc(clamp(150px,25cqw,250px) + 72px)}
@container(max-width:710px){.qlt .qtrailGroup{grid-template-columns:minmax(0,1fr)}.qlt .qtrailRow{grid-template-columns:43px minmax(0,1fr) 52px}.qlt .qtrailRow .sub{grid-column:2/-1;margin-top:-4px}.qlt .qtrailDates{margin:0 60px 0 51px}}
`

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
