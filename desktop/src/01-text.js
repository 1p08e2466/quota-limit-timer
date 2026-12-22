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
