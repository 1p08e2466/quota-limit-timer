---
name: add-contract
description: Use when adding, changing or hiding a contract, or noting an announced reset, in Quota Limit Timer (Limit Timer).
---
# Set up Quota Limit Timer

Everything here is done with `hermes quota-limit-timer …`. You do not need to read the plugin's code, edit `config.yaml` or restart anything: a change shows up within two minutes.

```
hermes quota-limit-timer list                    # each line starts with the id; also the logins Hermes has
hermes quota-limit-timer check FILE              # try blocks, save nothing
hermes quota-limit-timer check FILE --shape      # also show what an http service answered
hermes quota-limit-timer add FILE                # check, then save
hermes quota-limit-timer remove ID               # delete a saved block
hermes quota-limit-timer contribute SOURCE FILE  # store balances a script has read
```

FILE is YAML or JSON with one block or a list of blocks. `-` reads standard input.

`add` with an id that is already saved **replaces the whole block**. Only a block with nothing but `id` and `name`, `enabled` or `rates` changes just those, without reading the service: `{id: example, name: New name}` renames, `{id: example, enabled: false}` hides.

## Which way

Run `list` first, then take the first line that fits:

| Situation | Do |
| --- | --- |
| It is already in `list` | Nothing, or add a block with that id to rename, hide or rate it |
| Hermes can sign in to the service | The user runs `hermes auth add PROVIDER`; it then appears by itself |
| Second key of a service with a preset (`mistral`) | A block with `preset` |
| The service documents a usage API with a key | A block with `source: http` |
| Only its command line tool, a local file or a script can tell | A script and `contribute` |
| Only its website shows it | Tell the user it cannot be read. Do not use browser cookies or undocumented addresses |

If you do not know the service, search its official documentation for "usage API", "quota" or "billing" before choosing. Do not invent an address or a field name.

**Order, colours, names and conversion rates typed on the page, the marks and the status bar are stored in Hermes Desktop.** They win over a block's `name` and `rates`, and you cannot change them from here; tell the user to open *Limit Timer* and use *Colours, sizes, names and status bar*, or the row itself.

## http, step by step

1. Find in the official documentation: the address, how the key is sent, and what the numbers mean.
2. Write a first block to a temporary file. `key` is the **name** of an environment variable, never the key itself. The user puts the key in Hermes's `.env` (`hermes config env-path` prints where).

```yaml
id: example
name: Example
source: http
url: https://api.example.com/v1/usage
key: EXAMPLE_API_KEY
windows:
  - { label: Weekly, used: week.percent, reset: week.resets_at }   # a path with [ ] needs quotes, see 4
```

3. Run `check FILE --shape`. It prints the answer of the service; texts that could be private appear as `<text, 10 characters>`. For example:

```json
{"plan": {"name": "Pro"},
 "limits": [{"kind": "5h", "percent": 20, "resets_at": "2026-12-23T03:10:00Z"}],
 "week": {"left": 300, "quota": 400, "seconds_left": 86400}}
```

4. Point the paths at those fields. The whole block for the answer above:

```yaml
id: example
name: Example
source: http
url: https://api.example.com/v1/usage
key: EXAMPLE_API_KEY
plan: plan.name
windows:
  - { label: Session, used: "limits[kind=5h].percent", reset: "limits[kind=5h].resets_at" }
  - { label: Weekly, remaining: week.left, limit: week.quota, reset_in: week.seconds_left }
```

5. Run `check` again and compare `remaining` (percent left) with the service's own usage page, or ask the user to. **Two mistakes give a believable wrong number, and `check` cannot notice them:** swapping `used` and `remaining`, and a share from 0 to 1 without `limit: 1` (0.35 is then read as 0.35%, not 35%).
6. Show the user the address the key is sent to. Then run `add`.

Fields of a window:

- `label`: use `Session` (5 hours), `Weekly` and `Monthly` for windows that share one allowance; only these get a forecast. Any other label is shown without one.
- Either `used` or `remaining`: a percentage from 0 to 100. With `limit` (a path or a number) both are amounts. A share from 0 to 1 needs `limit: 1`.
- `reset`: ISO time with an offset, or Unix time. Or `reset_in`: seconds from now.
- `total` and `unit`: paths that only add an amount such as `4.53 / 150 USD`.

Fields of the block:

- `auth`: how the key is sent. Default `Authorization: Bearer {key}`; for example `auth: "X-Api-Key: {key}"`, with the quotes.
- `headers`: fixed extra headers. `body`: makes it a POST; only for a request that reads.
- `urls: {name: address}` instead of `url` reads several; every path then starts with the name.
- `plan`, `resets`: paths to the plan name and to the number of resets the user can still trigger.
- `key` may be a list of names; the first one that is set is used.
- Addresses must be https; http only for `localhost`, `127.0.0.1` and `::1`.

Paths: `a.b`, `a[0].b`, `a[kind=weekly].b`. Quote a path that has brackets.

## A script and contribute

Write a script that prints JSON, and pipe it in. `remaining` is the percentage **left**; use `null` when unknown, never 0.

```json
[{"id": "example", "name": "Example", "windows": [
  {"label": "Weekly", "remaining": 75, "reset": "2026-12-28T00:00:00Z"}]}]
```

```
my-script | hermes quota-limit-timer contribute example -
```

- `example` after `contribute` is SOURCE: a short name for your script (a-z, 0-9, `_`, `-`). It need not match an `id`; one source can send several contracts.
- `label` as for `http`: `Session`, `Weekly` or `Monthly` for a forecast.
- A window takes `label`, `remaining`, `reset` and, to show an amount, `detail`: what was **used** and the limit, such as `"660 / 1000 credits"`. `used`, `limit` and paths work only in `http` blocks, so calculate the percentage in the script.
- `id` and `windows` are required. Optional: `name`, `provider`, `plan`, `details`, `resets`, `rates`, and `fetched` (when it was read; now if left out).
- Each call replaces everything SOURCE sent before; send `[]` to remove it. If reading fails, send nothing: the last balance stays, marked with its time.
- Repeat it at least every 20 minutes. For example, put a script with the line above in Hermes's `scripts` folder and run `hermes cron create 20m --no-agent --script NAME.sh --deliver local`.
- Ask the user before scheduling anything.

## Other blocks

```yaml
- id: codex-work          # one login out of several
  name: Codex work
  source: hermes
  provider: openai-codex
  account: work           # label or id from `list`; leave out for the login in use
- id: mistral-work        # second key of a known service
  preset: mistral
  key: MISTRAL_WORK_API_KEY
- id: openrouter          # hide a row
  enabled: false
```

- `id` is permanent: history and colours belong to it. Never change it.
- `provider` matches the chats of that provider to the contract.
- `rates`: `{"Session>Weekly": 16}` means one full 5-hour window spends 16% of the week; `{"days:Monthly": 30}` is the length of a month. Only enter a measured or published number. Leave it out otherwise.
- Hermes merges two logins to the same account.
- A preset with another `url` needs its own `key`.

## Announced resets

For a reset a service promised outside its schedule. What is left at that moment is lost, so it becomes a deadline.

```
hermes quota-limit-timer announce openai-codex 2026-12-24T09:00-08:00 --window Weekly --note "Launch" --url https://…
hermes quota-limit-timer unannounce openai-codex
```

- Enter only what the service or its staff published for the user's plan, with its address. Not a rumour.
- Give the time zone offset, and tell the user the time in theirs. If only a day is known, use its earliest moment.
- Use `--window` only if the announcement names a window.
- To correct an entry, `unannounce` first; that removes every entry for that name.
- A manual ("banked") reset is not one of these.

## When it does not work

| Message | Meaning |
| --- | --- |
| none of the environment variables … is set | Ask the user to put the key in Hermes's `.env` (`hermes config env-path` prints where). Never ask for the key in chat |
| the service refused the sign-in or key | Wrong key, wrong `auth`, or an expired sign-in |
| the response had none of the windows / no window had a number | Wrong paths. Compare them with `check FILE --shape` |
| the service asked to wait | Try again after 30 minutes, not sooner |
| no single login has that label or id | Take the label or id from `list` |
| `invalid choice: 'quota-limit-timer'` | `hermes plugins enable quota-limit-timer` |

## Finish

Run `list` and check that the row is there, also a contributed one, and that there is no problem line. Tell the user what was added, which address is read, and which variable holds the key.
