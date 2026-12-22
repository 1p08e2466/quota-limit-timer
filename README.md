# Quota Limit Timer

A [Hermes Desktop](https://hermes-agent.nousresearch.com) plugin that shows all your AI subscriptions on one page, as timers, so you do not forget to use the tokens you have paid for. Free and open source.

![Limit Timer page](docs/page.png)

- **One row per subscription.** What is left, and when it resets.
- **Made as a timer.** Balance and remaining time share one bar. If the colour reaches past the black mark, you are using it more slowly than time passes; if it stops short, faster.
- **The line you must not miss.** You cannot spend a week's allowance in an hour, because the 5-hour limit slows you down. The orange *use-up line* shows roughly how long spending the rest takes. If the reset is closer than that, some of it will probably be lost.
- **Set up by Hermes itself.** Ask Hermes to install it, add a subscription or note an announced reset. You do not have to write settings.

**Languages:** English and Japanese. It follows the language of Hermes Desktop; any other language shows English.

## Does it work with mine?

| Subscription | What is shown | State |
| --- | --- | --- |
| ChatGPT / Codex | 5-hour, weekly | Used daily with Plus |
| Claude | 5-hour, weekly | Read with Pro, both by Hermes's own Claude sign-in and through a Claude subscription provider plugin |
| OpenCode Go | 5-hour, weekly, monthly | Used daily |
| Mistral | Monthly budgets (Vibe, API) | Used daily, with an API key |
| Others for which Hermes reports account usage, such as OpenRouter | What Hermes reports | Appear by themselves; not tested |
| Gemini | The monthly allowance of Google AI Ultra, with Hermes's Google plugin | Not tested. Other Gemini plans: nothing by itself |
| Any service with a documented usage API, or a script that knows the balance | What you choose | Ask Hermes to add it |

Subscriptions Hermes is signed in to appear without any settings. The balance comes from the service, so what you use outside Hermes is included.

| Hermes runs on | State |
| --- | --- |
| Linux or WSL, with Desktop on Windows | Used daily |
| Windows, with Desktop on the same computer | Balances are read and stored; the page itself has not been tried |
| macOS | Not tested |

It needs Hermes 1.0.8 or later.

## Install

Ask Hermes:

> Install the plugin 1p08e2466/quota-limit-timer and enable it.

Or run it yourself:

```
hermes plugins install 1p08e2466/quota-limit-timer --enable
```

Then open **Limit Timer** in the Desktop sidebar. To add something it does not show yet, ask Hermes, for example: *"Add my second Codex account to Limit Timer."*

If Desktop is connected to Hermes on another computer or in WSL, install it from Desktop instead: **Capabilities → Plugins → Install**, then enter `1p08e2466/quota-limit-timer`. That puts the page on the computer running Desktop and the rest where Hermes runs.

**Remove:** ask Hermes, or run `hermes plugins remove quota-limit-timer`. If you installed it from Desktop, remove it there. This also removes its settings. The recorded balances and token counts stay in `plugin-data/quota-limit-timer` in the Hermes folder (usually `~/.hermes`); delete that folder too if you do not want to keep them.

## Reading the screen

| On the screen | Meaning |
| --- | --- |
| **Balance**, coloured bar | What is left now |
| **Reset timer**, black mark | Time left until the reset. It moves left |
| **Use-up line**, orange mark | Roughly how long it takes to use up the balance, measured from the left like the black mark. **Black right of orange:** there is time. **Black left of orange:** some of it will probably be lost |
| **Expires unused**, orange stripes | What will probably be left over even if you use as much as you can |
| **Shorter window refills**, thin lines | When the 5-hour (or weekly) window refills before the deadline |
| Ring | The 5-hour window: the number is what is left, the black mark its reset timer. The dark grey part is *blocked*: the weekly or monthly balance is too low to use that part |
| *Even pace*, *pt* | What you would have used by now at a constant rate, and the difference in percentage points |
| *Rates* | How much of the week one full 5-hour window spends. The forecasts need it; 16% is preset for Codex and Claude |

Point at a label on the page to read the same there.

The **status bar** below the chat shows the same for the subscription the current chat uses. **History** draws the balances of the last 2, 7 or 14 days as lines. Open a row to see what its whole allowance is worth in tokens and API prices.

## Good to know

**Some timers do not start until you use the service.** The 5-hour timer of ChatGPT / Codex and OpenCode Go starts with your first use, not when the window refills. Waiting does not bring the next refill closer. If you want as many refills as possible, use a little early. Until then the page shows *Full* instead of a countdown. Other windows and services may behave the same way.

**Some things are simple on purpose.** The use-up line only answers "how long at full speed?" and ignores refill times, because an exact line jumps around and is harder to read. If you prefer the exact moment, choose *Waste starts* under *Colours, sizes, names and status bar*.

**Treat every forecast as an estimate.** It assumes that you can use a refilled window at once, so plan with some margin. The preset rates were measured on Plus and Pro only; on another plan, enter your own: click *Rates* below the service's name. Services report rounded balances, sometimes late, and can change their limits or rules at any time. When it matters, check the service's own page.

**A second login starts a new history.** When you add a second login of the same service, its row becomes two new ones. [How to keep the old one](docs/REFERENCE.md#logins-failed-reads-and-forecasts).

This is an unofficial plugin, not affiliated with any of the services.

## Privacy

- It never sees the sign-ins of your subscriptions; Hermes asks for the balances. If a Mistral API key is set in Hermes, the plugin uses it by itself to ask Mistral, and only Mistral, for the balance.
- It keeps 14 days of balances and of token counts per model call, on the computer where Hermes runs. No messages, no keys.
- No telemetry. Nothing is sent anywhere except the balance requests, and Hermes may download public price lists.
- Two details come from parts of Hermes that are not a documented interface: the split by login and the API prices. If a Hermes update changes them, only those two disappear.

[Every request and every stored item](docs/REFERENCE.md#network-files-and-credentials)

## More

- [Reference](docs/REFERENCE.md): settings and commands, announced resets, proxies, using the balances from another plugin
- [Changes](CHANGELOG.md)
- [Changing the code](AGENTS.md), for people and agents
- Problems and ideas: [issues](https://github.com/1p08e2466/quota-limit-timer/issues). `hermes quota-limit-timer list` shows what is read and why something is missing. Remove account names before posting it.

[MIT License](LICENSE)
