"""Quota Limit Timer: remaining subscription allowance, reset times and their history.

The Desktop page and other plugins read the same gateway methods:

    plugin.quota-limit-timer.snapshot    {refresh?, wait?}               current contracts
    plugin.quota-limit-timer.history     {}                              hourly samples and token counts, 14 days
    plugin.quota-limit-timer.contribute  {source, contracts}             readings from another plugin

What is read comes from the ``contracts`` setting plus every sign-in Hermes already has.
"""
from pathlib import Path


def register(ctx):
    from . import cli
    from .service import Service
    from .store import Store

    def setting(key):
        return ctx.get_config(key, default=[])

    store = Store(ctx.plugin_id)
    ctx.on_unload(store.flush)
    service = Service(store, lambda: setting('contracts'), announced=lambda: setting('announced_resets'))
    ctx.register_rpc('snapshot', lambda params, **_: service.snapshot(
        refresh=params.get('refresh') is True, wait=params.get('wait', 0)))
    ctx.register_rpc('history', lambda params, **_: service.history())
    ctx.register_rpc('contribute', lambda params, **_: service.contribute(
        params.get('source'), params.get('contracts')))
    for hook in ('post_api_request', 'post_auxiliary_call'):
        ctx.register_hook(hook, lambda **kw: service.spent(kw, ctx.profile_name))
    # Reads during use also record; this covers the hours nobody has the page open.
    ctx.register_idle_task('history', lambda run: service.record(), interval_hours=1, min_idle_hours=0,
                           first_run='immediate')
    ctx.register_cli_command('quota-limit-timer', 'List, check and add subscription contracts', cli.setup,
                             lambda args: raise_exit(cli.run(args, setting, ctx.set_config, lambda: service.snapshot(wait=25)['contracts'],
                                                             service.contribute, service.contributed)))
    ctx.register_skill('add-contract', Path(__file__).parent / 'skills' / 'add-contract' / 'SKILL.md')


def raise_exit(code):
    if code:
        raise SystemExit(code)
