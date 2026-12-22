"""Tokens Hermes itself spent, call by call, to set against the balance a service reports."""
import logging
import time

log = logging.getLogger(__name__)
RETRY_SECONDS = 6 * 3600
_missed = {}  # (provider, model) -> when its price was last looked up in vain
BUCKETS = {'input': 'input_tokens', 'output': 'output_tokens', 'read': 'cache_read_tokens', 'write': 'cache_write_tokens'}


def call(kw, profile):
    """The row for one model call from Hermes's hook payload, or None when it reported no tokens."""
    usage = kw.get('usage')
    if not isinstance(usage, dict) or not kw.get('provider') or not kw.get('model'):
        return None
    counts = {k: v if type(v := usage.get(field)) is int and v > 0 else 0 for k, field in BUCKETS.items()}
    if not any(counts.values()):
        return None
    ended = kw.get('ended_at')
    return {'at': ended if isinstance(ended, (int, float)) else time.time(), 'provider': str(kw['provider']),
            'model': str(kw['model']), 'profile': profile, **counts,
            'tiers': [list(x) for x in usage.get('cache_write_by_ttl') or ()]}


def price(row):
    """What the call would cost at the maker's public API price, or None when that is unknown.

    A subscription route itself is priced at zero, so the maker's own route is asked instead."""
    route = provider, model = row['provider'], row['model'].split('[')[0]
    if time.monotonic() - _missed.get(route, -RETRY_SECONDS) < RETRY_SECONDS:
        return None
    if provider == 'openai-codex':
        provider = 'openai'
    elif provider.startswith('claude-subscription-'):
        provider = 'anthropic'
    try:
        # Hermes's price table is not on the documented plugin list; without it only tokens are shown.
        from agent.usage_pricing import CanonicalUsage, estimate_usage_cost

        found = estimate_usage_cost(model, CanonicalUsage(
            **{field: row[k] for k, field in BUCKETS.items()}, cache_write_by_ttl=tuple(map(tuple, row['tiers']))), provider=provider)
        if found.amount_usd is not None and found.amount_usd > 0:
            return float(found.amount_usd)
    except Exception:
        log.debug('no price for a call', exc_info=True)
    _missed[route] = time.monotonic()
    return None
