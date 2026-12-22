# Working on Quota Limit Timer

For agents and people who change this plugin's code. To add a subscription or change settings you do not need this file or the code: read [skills/add-contract/SKILL.md](skills/add-contract/SKILL.md). What the plugin does is in [README.md](README.md).

Keep this file true: change it together with the code it describes.

## Two halves

| Half | Files | Runs in |
| --- | --- | --- |
| Reading and storing | `*.py` | the Hermes gateway, and each `hermes quota-limit-timer` command |
| Page and status bar | `desktop/src/*.js`, joined into `desktop/plugin.js` | Hermes Desktop |

They talk only through the three `plugin.quota-limit-timer.*` methods in [docs/REFERENCE.md](docs/REFERENCE.md). Never edit `desktop/plugin.js`; it is generated.

## Change, test, apply

Run these in the repository:

```
node desktop/build.mjs                               # after every change in desktop/src
node --test tests/*.test.mjs                         # needs Node only
hermes --run-module unittest discover -s tests       # uses Hermes's own Python
hermes plugins validate .
```

Then make the running Hermes use it. **Nothing has to be restarted, and no process has to be killed:**

| You changed | To apply |
| --- | --- |
| `desktop/src` | Build. If this repository is linked into the plugins folder (below) and Desktop runs on the same computer, Desktop reloads it by itself. If Desktop runs on another computer, or on Windows with Hermes in WSL, copy the built `desktop/plugin.js` to `~/.hermes/desktop-plugins/quota-limit-timer/plugin.js` there (Windows: `%LOCALAPPDATA%\hermes\desktop-plugins\quota-limit-timer\plugin.js`, from WSL below `/mnt/c/Users/NAME/AppData/Local`); it then reloads by itself |
| `*.py`, `plugin.yaml`, the skill | The reload command below. `hermes quota-limit-timer …` commands use new code at once |
| Settings (`contracts`, `announced_resets`) | Nothing; they are read again within two minutes |

```
hermes --run-module timeit -n 1 -r 1 "from hermes_cli.plugins_activation import reload_running_gateway as r; print(r())"
```

It prints `'reloaded': True`. `None` means no gateway is running or it did not answer. Only if it fails, `hermes gateway restart` does the same but interrupts running chats: ask the user first.

A reload only helps if Hermes loads this repository: `readlink -f ~/.hermes/plugins/quota-limit-timer` must print its path. If it is an installed copy, change that copy's files or link this one. Use the `hermes` command and `HERMES_HOME` of the Hermes you want to change.

Link a checkout once instead of installing it: `ln -s "$PWD" ~/.hermes/plugins/quota-limit-timer`, then `hermes plugins enable quota-limit-timer`.

To try something without touching the user's settings, use an empty Hermes home:

```
export HERMES_HOME=$(mktemp -d); mkdir $HERMES_HOME/plugins; ln -s "$PWD" $HERMES_HOME/plugins/quota-limit-timer
hermes plugins enable quota-limit-timer; hermes quota-limit-timer list
```

## Where things are

| File | Content |
| --- | --- |
| `presets.py` | Services known by name, written as ordinary blocks |
| `contracts.py` | Checks blocks; `SOURCES` lists the kinds of source; `plan` decides what is read |
| `readers.py` | Readings from Hermes sign-ins, and the shape of a reading (`window`, `reading`) |
| `web.py` | The `http` source |
| `service.py` | Cache, refresh, contributions, `snapshot` |
| `store.py`, `spend.py` | SQLite: readings, hourly history, tokens per model call |
| `cli.py` | `hermes quota-limit-timer …` |
| `desktop/src/01-text.js` | Every visible word, English and Japanese, and small helpers for times and tips |
| `desktop/src/02-style.js` | CSS, with colours from the Hermes theme |
| `desktop/src/03-forecast.js` | All arithmetic, no drawing |
| `desktop/src/04-gauge.js` | Bar, ring and the words beside them |
| `desktop/src/05-trail.js`, `05-worth.js` | History; what an allowance is worth |
| `desktop/src/06-page.js`, `07-strip.js`, `08-plugin.js` | Page; status bar and matching a chat to a contract; registration |

## Common changes

- **A service with a usage API**: try it as a block first (the skill). To ship it, copy that block into `PRESETS` in `presets.py`, without `id`. No other code.
- **A new kind of source**: one check and one reader in `contracts.SOURCES`. The reader returns `readers.reading(...)` or raises `readers.ReadError(code)`, with a code from `REASONS` in `cli.py` and an `error_<code>` text in `01-text.js`.
- **A service only a script can read**: no code here; use `contribute`, see the skill.
- **A word on the page**: `01-text.js`, in both `en` and `ja`. If the README or `docs/REFERENCE.md` uses the English word, there too.
- **A new mark or label**: also give it a `tip_…` text, shown with `tip(text, node)`, never with `title`, which opens slowly. The tip of a bar or ring says only what its row does not show.
- **Another spelling of a window**: `LABELS` in `readers.py`, written in lower case, to `Session` (5 hours), `Weekly` or `Monthly`. Forecasts work only for these three.

Add a test for what you change. The JavaScript tests load the built `plugin.js`, so build first. Raise `version` in `plugin.yaml`: the last number for a fix, the middle one for something new. Say in `CHANGELOG.md` what users will notice.

## Rules

- Unknown is `null`, never 0. A failed read keeps the last balance with its own time.
- Never guess: not a conversion rate, not which of two contracts a chat uses.
- Never read a sign-in token, another application's files or a browser cookie. Never return a key, a path or a raw error text to the page.
- Use documented Hermes imports only. The exceptions are `readers._model_rows` and the price lookup in `spend.py`.
- Do not write to the user's settings except through the commands.
- Colours must stay apart with red-green colour blindness (protanopia): balance and *expires unused* are blue and orange for that reason. Do not make the balance green by default, and use no purple. The balance must also differ from the empty track in lightness.
- The page is kept simple on purpose. No advice on what the user should do, and no text that repeats what the row shows.

## Facts that are easy to get wrong

- Some services start a window only on its first use. At 100% its reset time then moves along with the clock or is missing. `describeWindow` treats that as *not started*.
- An announced reset loses what is left, so it is a deadline. It never changes the window's own `reset`.
- The use-up line ignores refills on purpose. The exact version is `wasteStart`.
- Contract ids are permanent; history and colours belong to them.
- After a 429 answer a contract waits 30 minutes to 4 hours (`BACK_OFF_SECONDS`). Reloading the plugin forgets this, so do not reload in a loop.
