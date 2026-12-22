"""Turn the ``contracts`` setting, the presets and Hermes's sign-ins into one list of jobs.

Every contract is a block naming a source. To add a kind of source, add its check and reader to
SOURCES; forecasts, history, the page and other plugins only ever see the resulting reading.
"""
import math
import re
from dataclasses import dataclass
from typing import Callable
from urllib.parse import urlsplit

from . import readers, web
from .presets import PRESETS

COMMON = {'id', 'name', 'source', 'preset', 'enabled', 'provider', 'rates'}


@dataclass
class Job:
    read: Callable
    configured: bool = False
    name: str = ''


def _need(ok, message):
    if not ok:
        raise ValueError(message)


def _str(value):
    return isinstance(value, str) and bool(value.strip())


def _path(value, field):
    _need(_str(value) and re.fullmatch(r'(?:\[(?:-?\d+|[^=\]]+=[^\]]*)\]|(?:^|\.)[^.\[\]]+)+', value),
          f'{field} must be a path such as data.week.percent, list[0].used or list[kind=weekly].used')


def _url(value):
    parts = urlsplit(value) if _str(value) and not re.search(r'[\s\x00-\x1f\x7f]', value) else None
    local = parts and parts.scheme == 'http' and parts.hostname in ('localhost', '127.0.0.1', '::1')
    _need(parts and parts.hostname and (parts.scheme == 'https' or local), 'url must be https (http only for localhost)')
    _need('@' not in parts.netloc, 'url must not contain a login')


def _check_hermes(block):
    _need(_str(block.get('provider')), 'provider is required')
    _need(block['provider'] in readers.hermes_providers(),
          f"Hermes reports no usage for provider {block['provider']!r}; known: {', '.join(sorted(readers.hermes_providers()))}")
    _need('account' not in block or _str(block['account']), 'account must be a login label or id')


def _check_http(block):
    _need(('url' in block) != ('urls' in block), 'give either url or urls')
    urls = block.get('urls', {'': block.get('url')})
    _need(isinstance(urls, dict) and urls, 'urls must map a name to each address')
    for url in urls.values():
        _url(url)
    names = block.get('key', [])
    names = [names] if isinstance(names, str) else names
    _need(isinstance(names, list) and all(_str(n) and re.fullmatch(r'[A-Z][A-Z0-9_]*', n) for n in names),
          'key must be the NAME of an environment variable, never the key itself')
    auth = block.get('auth', 'Authorization: Bearer {key}')
    _need(_str(auth) and re.fullmatch(r'[A-Za-z0-9-]+:.*\{key\}[^\r\n]*', auth), "auth must look like 'X-Api-Key: {key}'")
    headers = block.get('headers', {})
    _need(isinstance(headers, dict) and all(_str(k) and isinstance(v, str) for k, v in headers.items()), 'headers must map names to text')
    _need(isinstance(block.get('body', {}), (dict, list)), 'body must be JSON')
    for field in ('plan', 'resets'):
        if field in block:
            _path(block[field], field)
    rows = block.get('windows')
    _need(isinstance(rows, list) and 0 < len(rows) <= 20, 'windows must list 1 to 20 windows')
    seen = set()
    for row in rows:
        _need(isinstance(row, dict) and _str(row.get('label')), 'each window needs a label')
        extra = set(row) - {'label', 'used', 'remaining', 'limit', 'total', 'unit', 'reset', 'reset_in'}
        _need(not extra, f"unknown window field: {', '.join(sorted(map(str, extra)))}")
        _need(('used' in row) != ('remaining' in row), 'each window needs either used or remaining')
        _need(row['label'] not in seen, f"window label {row['label']!r} is used twice")
        seen.add(row['label'])
        for field in ('used', 'remaining', 'total', 'unit', 'reset', 'reset_in'):
            if field in row:
                _path(row[field], field)
        if isinstance(row.get('limit'), str):
            _path(row['limit'], 'limit')
        else:
            _need('limit' not in row or (type(row['limit']) in (int, float) and 0 < row['limit'] < math.inf), 'limit must be a path or a positive number')
    notes = block.get('notes', [])
    _need(isinstance(notes, list) and all(isinstance(n, dict) and set(n) == {'text', 'when'} and _str(n['text']) for n in notes),
          'notes need text and when')
    for note in notes:
        _path(note['when'], 'when')


def _read_hermes(block):
    slug, name = block['provider'], block.get('name') or readers.hermes_providers()[block['provider']]
    if block.get('account'):
        return readers.read_account(slug, name, block['account'])
    # Naming a provider is the user's consent to read one Hermes would only read on demand.
    return readers.read_hermes(slug, name, explicit=True)


SOURCES = {
    'hermes': ({'account'}, _check_hermes, _read_hermes),
    'http': ({'url', 'urls', 'key', 'auth', 'headers', 'body', 'plan', 'resets', 'windows', 'notes'}, _check_http, web.read),
}


def parse(raw):
    """One block, completed from its preset; ValueError says what to change."""
    _need(isinstance(raw, dict), 'each contract must be a mapping')
    _need(_str(raw.get('id')) and len(raw['id']) <= 120 and '\n' not in raw['id'], 'id is required')
    _need(isinstance(raw.get('enabled', True), bool), 'enabled must be true or false')
    if raw.get('enabled') is False:
        return {'id': raw['id'], 'enabled': False}
    _need(raw.get('preset') is None or _str(raw['preset']) and raw['preset'] in PRESETS, f"unknown preset; known: {', '.join(PRESETS)}")
    block = {**PRESETS.get(raw.get('preset'), {}), **raw}
    if 'url' in raw or 'urls' in raw:
        # A preset's key belongs to the preset's own host; it must never follow a changed address.
        _need(raw.get('preset') is None or 'key' in raw, 'a preset with another url needs its own key')
    if 'url' in raw:
        block.pop('urls', None)
    _need(_str(block.get('source')) and block['source'] in SOURCES, f"source must be one of: {', '.join(SOURCES)}")
    fields, check, _ = SOURCES[block['source']]
    extra = set(block) - COMMON - fields
    _need(not extra, f"unknown field for source {block['source']}: {', '.join(sorted(map(str, extra)))}")
    for field, limit in (('name', 80), ('provider', 120)):
        _need(field not in block or (_str(block[field]) and len(block[field]) <= limit), f'{field} must be text')
    rates = block.get('rates', {})
    _need(isinstance(rates, dict) and all(
        _str(k) and type(v) in (int, float) and 0 < v <= (366 if k.startswith('days:') else 100) for k, v in rates.items()),
        "rates must look like {'Session>Weekly': 16} or {'days:Monthly': 30}")
    check(block)
    return block


def read(block):
    found = SOURCES[block['source']][2](block)
    if found is None:
        raise readers.ReadError('auth')
    return {**found, 'id': block['id'], 'rates': block.get('rates', {})}


def load(raw):
    """``(blocks, problems)``; one bad block never hides the others."""
    if raw in (None, ''):
        raw = []
    if not isinstance(raw, list):
        return [], ['contracts must be a list']
    blocks, problems = {}, []
    for i, item in enumerate(raw):
        name = item.get('id') if isinstance(item, dict) else None
        try:
            block = parse(item)
            _need(block['id'] not in blocks, 'this id is used twice')
            blocks[block['id']] = block
        except ValueError as exc:
            problems.append(f'contracts[{i}] ({name or "no id"}): {exc}')
    return list(blocks.values()), problems


def hidden(raw):
    return {c['id'] for c in raw if isinstance(c, dict) and c.get('enabled') is False and _str(c.get('id'))} if isinstance(raw, list) else set()


def announcement(raw):
    """One entry of ``announced_resets``: a reset the service promised outside its own schedule."""
    _need(isinstance(raw, dict), 'each announced reset must be a mapping')
    extra = set(raw) - {'for', 'at', 'windows', 'note', 'url'}
    _need(not extra, f"unknown field: {', '.join(sorted(map(str, extra)))}")
    _need(_str(raw.get('for')), 'for must be a contract id or a provider')
    at = readers.iso(raw.get('at'))
    _need(at, 'at must be a time with an offset, such as 2026-12-24T09:00-08:00')
    rows = raw.get('windows') or []
    _need(isinstance(rows, list) and all(_str(w) for w in rows), 'windows must list window labels; leave it out for all')
    _need(raw.get('note') is None or _str(raw['note']), 'note must be text')
    if raw.get('url') is not None:
        _url(raw['url'])
    return {'for': raw['for'], 'at': at, 'windows': [readers.LABELS.get(w.strip().lower(), w) for w in rows],
            'note': (raw.get('note') or '')[:200] or None, 'url': raw.get('url')}


def announcements(raw):
    if raw in (None, ''):
        raw = []
    if not isinstance(raw, list):
        return [], ['announced_resets must be a list']
    found, problems = [], []
    for i, item in enumerate(raw):
        try:
            found.append(announcement(item))
        except ValueError as exc:
            problems.append(f'announced_resets[{i}]: {exc}')
    return sorted(found, key=lambda a: a['at']), problems


def unmatched(entry, rows):
    """Why an announced reset would change nothing for the contracts *rows*, or None."""
    found = [c for c in rows if entry['for'] in (c['id'], c['provider'])]
    if not found:
        return f"no contract or provider {entry['for']!r}; known: {', '.join(c['id'] for c in rows)}"
    labels = list(dict.fromkeys(w['label'] for c in found for w in c['windows']))
    wrong = [w for w in entry['windows'] if w.lower() not in [label.lower() for label in labels]]
    return f"{entry['for']} has no window {', '.join(wrong)}; known: {', '.join(labels)}" if labels and wrong else None


def automatic(explicit=False):
    """Everything Hermes is signed in to, one job per login, and the presets whose key is set."""
    jobs, logins = {}, readers.logins(fresh=explicit)
    for slug, name in readers.hermes_providers().items():
        if slug in logins:
            for row in logins[slug]:
                shown = f"{name} · {row['label'] or row['id']}"
                jobs[f"{slug}:{row['id']}"] = Job(lambda s=slug, n=shown, a=row['id']: readers.read_account(s, n, a), name=shown)
        else:
            jobs[slug] = Job(lambda s=slug, n=name: readers.read_hermes(s, n, explicit=explicit), name=name)
    for key, preset in PRESETS.items():
        jobs[key] = Job(lambda b={**preset, 'id': key}: _optional(b), name=preset['name'])
    return jobs


def _optional(block):
    try:
        return web.read(block)
    except readers.ReadError as exc:
        if exc.code == 'key':
            return None  # not configured
        raise


def plan(raw, explicit=False):
    """``({id: Job}, problems)`` for the current settings."""
    jobs = automatic(explicit)
    blocks, problems = load(raw)
    for block in blocks:
        jobs.pop(block['id'], None)
        if block.get('enabled') is False:
            continue
        if block['source'] == 'hermes':
            # The block replaces the automatic row of the login it names; other logins stay listed.
            wanted, slug = block.get('account'), block['provider']
            jobs = {k: j for k, j in jobs.items() if j.configured or not (
                k == slug if wanted is None else k.startswith(slug + ':') and readers.is_account(slug, k[len(slug) + 1:], wanted))}
    for block in blocks:
        if block.get('enabled') is not False:
            jobs[block['id']] = Job(lambda b=block: read(b), True, block.get('name') or block['id'])
    return jobs, problems
