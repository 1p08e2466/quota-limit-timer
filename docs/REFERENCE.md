# Quota Limit Timer reference

Details behind the [README](../README.md). A *contract* here is one subscription, or one login of it, shown as one row.

## Logins, failed reads and forecasts

Several logins of one provider are listed separately, once Hermes has them (`hermes auth add openai-codex`). Tested with simulated logins only. Hermes merges two logins to the same account, reports no plan name per login, may show a reading up to 15 minutes old without marking it, and for Claude reads only the login in use. When a provider gets its second login, its row is replaced by one per login with new ids, so history, name and colours start again there. To keep them, give each login a block with an id of your own (below) from the start.

Unknown is never shown as zero. A failed read keeps the last balance together with its time and the reason. Only the active Hermes profile is read.

Forecasts assume every window refills completely and can be used at once, so they are an upper limit. They need a conversion rate: how much of the weekly allowance one full 5-hour window spends. Defaults are 16% for Codex and Claude (measured on Plus and Pro only) and the published ratios for OpenCode Go. Change them by opening a contract.

*Waste starts*, the exact alternative to the use-up line, is the moment from which part of the balance can no longer be used if you use nothing until then. It follows the longer windows and counts a new 5-hour window from the moment you start using it.

## Add or change a contract

Ask Hermes: *"Use the skill quota-limit-timer:add-contract to add the balance of …"*. It writes a block, tries it and saves it only if the balance could be read. You can do the same yourself:

```yaml
- id: codex-work            # permanent; history and colours belong to it
  name: Codex work
  source: hermes            # a sign-in Hermes has
  provider: openai-codex
  account: work             # login label or id; leave out for the login in use
- id: mistral-work
  preset: mistral           # a second key for a known service
  key: MISTRAL_WORK_API_KEY
- id: example
  source: http              # any documented JSON usage endpoint
  url: https://api.example.com/v1/usage
  key: EXAMPLE_API_KEY      # the variable's name, never the key itself
  windows:
    - { label: Weekly, used: week.percent, reset: week.resets_at }
- id: openrouter
  enabled: false            # hide it
```

```
hermes quota-limit-timer list
hermes quota-limit-timer check FILE      # read, save nothing; --shape shows the response structure
hermes quota-limit-timer add FILE
hermes quota-limit-timer remove ID
```

The blocks are stored in `plugins.entries.quota-limit-timer.settings.contracts`. `enabled: false` also stops this plugin's own request, but Hermes reads the usage of its sign-ins for itself, for example when its model picker opens. All fields are described in [the skill](../skills/add-contract/SKILL.md). The command is unavailable under `plugins.isolation: host`; edit the setting there.

What cannot be configured: services whose balance needs a browser login, another app's files or a vendor command line tool. A script can send those with `hermes quota-limit-timer contribute`, and another plugin with the method of the same name.

## Announced resets

A service sometimes promises an extra reset for everyone. Ask Hermes: *"Note that Codex resets on Thursday at 9:00 Pacific"*, or:

```
hermes quota-limit-timer announce openai-codex 2026-12-24T09:00-08:00 --window Weekly --note "Launch" --url https://…
hermes quota-limit-timer unannounce openai-codex
```

The first argument is a contract id, or a provider to cover all its contracts. Leave `--window` out when every window is reset. If only a day is known, give its earliest moment. An unknown contract or window is refused. An entry stops counting once its time has passed, whether or not the reset came. Announcements are not looked up for you.

Manual resets are shown for ChatGPT / Codex, where Hermes receives their number. Neither their expiry nor the number for each of several logins is available. This plugin never uses one up.

## Network, files and credentials

| | |
| --- | --- |
| Requests | Account usage is requested by Hermes, with its own sign-in; this plugin never receives those tokens. If `MISTRAL_VIBE_API_KEY` or `MISTRAL_API_KEY` is set, the plugin sends it to `https://api.mistral.ai/v1/billing/`. An `http` contract you add sends the variable it names to the addresses it names, over HTTPS (plain HTTP only to this computer). A preset's own key is never sent to another address. Redirects are not followed. To price tokens, Hermes may download public price lists, for example from OpenRouter; no usage is sent. No inference is used and nothing is sent anywhere else. |
| Hermes internals | The split by login comes from the function behind Hermes's model picker, which is not on the documented plugin list. It returns no tokens. If it changes, only that split is lost. API prices come from Hermes's price table, also undocumented; without it only tokens are shown. |
| Schedule | At most once a minute while a page or the status bar asks for it (after a service answers that it is asked too often, only after 30 minutes, then up to 4 hours), and once an hour as a Hermes idle task for the history. Listing the logins of a provider makes Hermes refresh its own usage readings too, so while no provider has several logins this is done every ten minutes at most. |
| Stored by Hermes | The last readings (name, plan, balance, reset time) and 14 days of history (contract id, window, balance, reset time), and for each model call through Hermes its time, provider, model, profile and token counts for 14 days, in the plugin's own SQLite file. No credentials, sessions or messages. |
| Hermes settings | `contracts` and `announced_resets`, written only by the commands above or by you. |
| Stored by Desktop | Order, names, colours, conversion rates and route rules. |
| Not used | Shell commands, other applications' logins, telemetry, self-update. |

## Use the balances from another plugin

Any authenticated gateway client can call these methods. Declare the dependency in `plugin.yaml`:

```yaml
requires_plugins:
  - id: quota-limit-timer
    version_range: ">=0.1,<1"
```

| Method | Parameters | Result |
| --- | --- | --- |
| `plugin.quota-limit-timer.snapshot` | `refresh`: skip the one-minute cache. `wait`: seconds to wait for a running read, up to 25. | `{api, generated, refreshing, contracts, problems}` |
| `plugin.quota-limit-timer.history` | | `{samples: [{at, rows: [[contract, window, remaining, reset]]}], spend: {since, rows}}`, where `spend` adds up tokens per provider and model between samples |
| `plugin.quota-limit-timer.contribute` | `source`, `contracts` | `{accepted}` |

```js
const { contracts } = await host.request('plugin.quota-limit-timer.snapshot', {})
```

A contract is `{id, provider, name, plan, fetched, details, windows, resets, announced, logins, source, error}` and a window is `{label, remaining, reset, detail}`. `remaining` is a percentage or `null` when unknown. Check `fetched` before acting on a balance; it is `null` for a configured contract that was never read, and `error` says why. `problems` lists settings that could not be used. `resets` is the number of manual resets left, or `null`. `announced` lists coming resets as `{at, windows, note, url}`, with no windows meaning all; a window's own `reset` is never changed by them. `logins` is how many logins Hermes has for the provider, listed or not.

`contribute` adds services this plugin does not read. Each call replaces everything that `source` sent before. Send `id`, `fetched` and `windows`; `name`, `provider`, `plan`, `details`, `resets` and `rates` (such as `{"Session>Weekly": 50}`) are optional. Use the labels `Session`, `Weekly` and `Monthly` for windows that share one allowance. An `id` equal to a built-in contract replaces it for 15 minutes. A contract that is not sent again disappears after 14 days.

## What an allowance is worth

Open a contract to see it. It appears once Hermes has spent at least 5 points of a window since the plugin first ran, and uses the last 14 days.

- Only calls made through Hermes in the active profile are counted. Use in the vendor's own app lowers the balance without a call here, so the estimate would come out too low. Stretches where the balance fell by more than a point with no call are left out, and so are stretches worth less than half of the typical one. A steady small share of outside use cannot be detected.
- Dollars are the public API price of the same tokens. They are not a charge, and are shown only when Hermes knows the price of every model used.
- Services weigh models and cached tokens in their own way, so the figure changes with what you use.
- Calls through a proxy count for a contract when a route rule says so.

## Route rules

A proxy or a wrapped CLI hides which subscription pays. Add rules under *Colours, sizes, names and status bar*, one per line. The first match wins:

```
*/litellm/team-codex/* = openai-codex
```
