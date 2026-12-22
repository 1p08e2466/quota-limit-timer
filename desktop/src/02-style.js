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
