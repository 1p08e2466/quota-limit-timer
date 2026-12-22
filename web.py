"""The ``http`` source: ask a documented usage endpoint and pick the numbers out of its JSON."""
import re
from datetime import datetime, timedelta, timezone

from .readers import ReadError, reading, window

STATUS = {401: 'auth', 403: 'auth', 429: 'rate_limited'}


def pick(data, path):
    """``a.b``, ``a[0].b`` and ``a[kind=weekly].b``; None when anything on the way is missing."""
    for part in re.findall(r'\[[^\]]*\]|[^.\[\]]+', path or ''):
        if not part.startswith('['):
            data = data.get(part) if isinstance(data, dict) else None
        elif not isinstance(data, list):
            return None
        elif '=' in part:
            key, _, wanted = part[1:-1].partition('=')
            data = next((x for x in data if isinstance(x, dict) and str(x.get(key)) == wanted), None)
        else:
            index = int(part[1:-1])
            data = data[index] if -len(data) <= index < len(data) else None
    return data


def number(value):
    if isinstance(value, str):
        try:
            value = float(value.strip().rstrip('%'))
        except ValueError:
            return None
    return value if type(value) in (int, float) and value == value and abs(value) != float('inf') else None


def moment(value):
    """ISO text with an offset, or a Unix time in seconds or milliseconds."""
    at = number(value)
    if at is None:
        return value if isinstance(value, str) else None
    try:
        return datetime.fromtimestamp(at / 1000 if at > 1e11 else at, timezone.utc)
    except (OverflowError, OSError, ValueError):
        return None


def _window(body, spec):
    """None when the service does not report this window at all."""
    field = 'used' if 'used' in spec else 'remaining'
    raw = pick(body, spec[field])
    if raw is None:
        return None
    value, limit = number(raw), spec.get('limit')
    limit = number(pick(body, limit)) if isinstance(limit, str) else limit
    total = number(pick(body, spec['total'])) if spec.get('total') else None
    if 'limit' in spec:
        if total is None and isinstance(spec['limit'], str):
            total = limit
        value = 100 * value / limit if value is not None and limit is not None and limit > 0 else None
    used = None if value is None else value if field == 'used' else 100 - value
    unit, text = pick(body, spec['unit']) if spec.get('unit') else None, None
    if used is not None and total and total > 0:
        text = f"{total * used / 100:.2f} / {total:g} {unit or ''}".strip()
    reset = moment(pick(body, spec['reset'])) if spec.get('reset') else None
    if spec.get('reset_in') and (left := number(pick(body, spec['reset_in']))) is not None:
        try:
            reset = datetime.now(timezone.utc) + timedelta(seconds=left)
        except OverflowError:
            reset = None
    return window(spec['label'], used, reset, text)


def _key(names):
    from agent.secret_scope import get_secret

    return next((value for name in names if (value := (get_secret(name) or '').strip())), None)


def _get(url, block, key):
    import httpx

    headers = {'Accept': 'application/json', **block.get('headers', {})}
    if key:
        name, _, value = block.get('auth', 'Authorization: Bearer {key}').partition(':')
        headers[name.strip()] = value.strip().replace('{key}', key)
    body = block.get('body')
    try:
        # Redirects are not followed: one could carry the key to another host.
        response = httpx.request('GET' if body is None else 'POST', url, headers=headers, json=body,
                                 timeout=12, follow_redirects=False)
    except (httpx.HTTPError, httpx.InvalidURL, UnicodeError, ValueError):
        raise ReadError('network') from None
    if response.status_code != 200:
        raise ReadError(STATUS.get(response.status_code, 'failed'))
    try:
        found = response.json()
    except ValueError:
        found = None
    if not isinstance(found, (dict, list)):
        raise ReadError('format')
    return found


def fetch(block):
    """The response, or ``{name: response}`` for ``urls``. Only the first of several must succeed."""
    names = [block['key']] if isinstance(block.get('key'), str) else block.get('key') or []
    key = _key(names)
    if names and not key:
        raise ReadError('key')
    if 'url' in block:
        return _get(block['url'], block, key)
    found = {}
    for name, url in block['urls'].items():
        try:
            found[name] = _get(url, block, key)
        except ReadError:
            if not found:
                raise
    return found


def read(block):
    body = fetch(block)
    windows = [w for spec in block['windows'] if (w := _window(body, spec))]
    if not windows:
        raise ReadError('format')
    plan = pick(body, block['plan']) if block.get('plan') else None
    notes = [n['text'] for n in block.get('notes', []) if pick(body, n['when'])]
    resets = number(pick(body, block['resets'])) if block.get('resets') else None
    return reading(block.get('provider') or block['id'], block.get('name') or block['id'], windows,
                   resets=int(resets) if resets is not None and resets == int(resets) else None,
                   plan=plan if isinstance(plan, str) and plan else None, details=notes)
