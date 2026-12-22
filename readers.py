"""The ``hermes`` source: allowances Hermes reads itself, so this plugin never sees a sign-in token."""
import hashlib
import logging
import time
from datetime import datetime, timezone

log = logging.getLogger(__name__)

BUILT_IN = {'openai-codex': 'ChatGPT / Codex', 'anthropic': 'Claude', 'openrouter': 'OpenRouter'}
# Provider profiles whose display name is missing or longer than a table column.
NAMES = {'opencode-go': 'OpenCode Go', 'opencode-zen': 'OpenCode Zen'}
# One vocabulary for the windows the timer pairs with each other; other labels pass through.
LABELS = {'current session': 'Session', 'rolling window': 'Session', 'rolling (5h)': 'Session',
          'current week': 'Weekly', '5h': 'Session', 'week': 'Weekly', 'month': 'Monthly',
          'session': 'Session', 'weekly': 'Weekly', 'monthly': 'Monthly'}
login_counts = {}  # provider -> how many logins Hermes had when they were last listed


class Skipped(Exception):
    """Not read this time by the user's own setting; the last reading stays."""


class ReadError(Exception):
    """``code`` is shown to the user; provider messages can quote an account and are not."""

    def __init__(self, code):
        super().__init__(code)
        self.code = code


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def iso(value):
    if isinstance(value, str):
        try:
            value = datetime.fromisoformat(value)
        except ValueError:
            return None
    if not isinstance(value, datetime) or not value.tzinfo:
        return None
    return value.astimezone(timezone.utc).isoformat()


def window(label, used, reset=None, detail=None):
    """Unknown usage stays None: it must never look like an empty or a full allowance."""
    known = isinstance(used, (int, float)) and not isinstance(used, bool) and used == used
    return {'label': LABELS.get(str(label).strip().lower(), str(label)),
            'remaining': round(100 - max(0.0, min(100.0, used)), 5) if known else None,
            'reset': iso(reset), 'detail': str(detail) if detail else None}


def count(value):
    return value if type(value) is int and value >= 0 else None


def reading(provider, name, windows, *, plan=None, details=(), resets=None):
    """*resets*: full resets the user can still trigger by hand; None when the service does not say."""
    return {'id': provider, 'provider': provider, 'name': name, 'plan': plan, 'windows': windows,
            'details': [str(d) for d in details], 'resets': count(resets), 'fetched': now_iso()}


def hermes_providers():
    from providers import list_providers
    from providers.base import ProviderProfile

    found = dict(BUILT_IN)
    for profile in list_providers():
        if type(profile).fetch_account_usage is not ProviderProfile.fetch_account_usage:
            found.setdefault(profile.name, NAMES.get(profile.name)
                             or (profile.display_name or profile.name).removesuffix(' (subscription)'))
    return found


def read_hermes(slug, name, *, explicit=False):
    """A reading, or None when this agent is not signed in to *slug*."""
    from agent.account_usage import account_usage_policy, fetch_account_usage

    if not explicit and account_usage_policy(slug).get('fetch_mode') == 'on_demand':
        raise Skipped
    errors = []
    snapshot = fetch_account_usage(slug, read_only=True, on_error=errors.append)
    if snapshot is None:
        if errors:
            raise ReadError('failed')
        return None
    if snapshot.unavailable_reason:
        raise ReadError('rate_limited' if 'rate limited' in snapshot.unavailable_reason.lower() else 'failed')
    windows = [window(w.label, w.used_percent, w.reset_at, w.detail) for w in snapshot.windows]
    if not windows and not snapshot.details:
        return None
    # Hermes passes the service's answer through for fields it does not name itself.
    banked = (snapshot.raw or {}).get('rate_limit_reset_credits')
    return reading(slug, name, windows, plan=snapshot.plan, details=snapshot.details,
                   resets=banked.get('available_count') if isinstance(banked, dict) else None)


def _model_rows():
    # Hermes's own per-login view, the one its model picker shows. It carries labels, windows and
    # state but never a token. It is not on the documented plugin list, so it is used only here.
    from hermes_cli.inventory import build_model_options_payload, load_picker_context

    return build_model_options_payload(load_picker_context())['providers']


def accounts():
    """``{provider: [{id, label, state, windows}]}`` for providers with several logins."""
    try:
        rows = _model_rows()
    except Exception:  # a changed Hermes loses the split by login, not the balances
        log.warning('logins could not be listed', exc_info=True)
        return {}
    found = {}
    for row in rows:
        logins = (row.get('usage') or {}).get('accounts')
        if logins:
            found[row['slug']] = [{'id': _login_id(a, logins), 'label': a.get('label') or '',
                                   'state': a.get('state'), 'windows': a.get('windows') or []} for a in logins]
    login_counts.clear()
    login_counts.update({slug: len(rows) for slug, rows in found.items()})
    return found


def _login_id(login, logins):
    """A short digest, because an identity or a label can contain an account number or an address.

    Hermes can identify only some logins by account. For the others it uses a fingerprint of the
    token, which changes whenever the token is renewed; their label is what lasts."""
    lasting, label = str(login['id']), login.get('label')
    if lasting.startswith('fp:') and label and [a.get('label') for a in logins].count(label) == 1:
        lasting = f'label:{label}'
    return hashlib.sha256(lasting.encode()).hexdigest()[:8]


_none_at = None


def logins(fresh=False):
    """``accounts()``, asked again only every ten minutes while no provider has several logins:
    listing them makes Hermes read the usage of every provider once more."""
    global _none_at
    if not fresh and _none_at is not None and time.monotonic() - _none_at < 600:
        return {}
    found = accounts()
    _none_at = None if found else time.monotonic()
    return found


def _named(rows, wanted):
    return [r for r in rows if r['id'] == wanted] or [r for r in rows if r['label'] == wanted]


def is_account(slug, key, wanted):
    return [r['id'] for r in _named(accounts().get(slug, []), wanted)] == [key]


def read_account(slug, name, wanted, wait=8):
    """One login's reading. Hermes refreshes it in the background, so a cold one is waited for.

    Hermes does not say when it read a login; it calls one unknown after 15 minutes."""
    until = time.monotonic() + wait
    while True:
        rows = _named(accounts().get(slug, []), wanted)
        if len(rows) != 1:
            raise ReadError('account')
        row = rows[0]
        if row['state'] == 'unavailable':
            raise ReadError('auth')
        if row['windows']:
            return reading(slug, name, [window(w['label'], w['used_percent'], w['resets_at']) for w in row['windows']])
        if time.monotonic() >= until:
            raise ReadError('failed')
        time.sleep(1)
