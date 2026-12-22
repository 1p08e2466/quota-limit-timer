"""``hermes quota-limit-timer``: try a contract before saving it, and note announced resets. Used by people and by the bundled skill."""
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from . import contracts, readers, web
from .presets import PRESETS

REASONS = {
    'key': 'none of the environment variables named in key is set', 'auth': 'the service refused the sign-in or key',
    'account': 'no single login has that label or id; see: hermes quota-limit-timer list',
    'network': 'the service could not be reached', 'rate_limited': 'the service asked to wait; try again later',
    'format': 'the response had none of the windows; see: check --shape', 'failed': 'the read failed'}


def setup(parser):
    subs = parser.add_subparsers(dest='action', required=True)
    subs.add_parser('list', help='read every contract now and show the logins Hermes has')
    check = subs.add_parser('check', help='validate and read contracts from a YAML or JSON file without saving')
    check.add_argument('file', help='path, or - for standard input')
    check.add_argument('--shape', action='store_true', help='show the structure of an http response, with long text hidden')
    add = subs.add_parser('add', help='check, then save; replaces the block with the same id, or changes only its name, enabled or rates if nothing else is given')
    add.add_argument('file', help='path, or - for standard input')
    send = subs.add_parser('contribute', help='store balances another program has read; replaces what this source sent before')
    send.add_argument('source', help='short name of the program: a-z, 0-9, _ and -')
    send.add_argument('file', help='YAML or JSON with a contract or a list of them, or - for standard input')
    subs.add_parser('remove', help='remove a contract from the settings').add_argument('id')
    tell = subs.add_parser('announce', help='plan for a reset the service announced')
    tell.add_argument('for_', metavar='for', help='contract id or provider')
    tell.add_argument('at', help='earliest time it can happen, with an offset: 2026-12-24T09:00-08:00')
    tell.add_argument('--window', action='append', default=[], help='only this window, such as Weekly; repeatable')
    tell.add_argument('--note')
    tell.add_argument('--url', help='where it was announced')
    subs.add_parser('unannounce', help='forget the announced resets of a contract or provider').add_argument('for_', metavar='for')


def shape(value):
    if isinstance(value, dict):
        return {k: shape(v) for k, v in value.items()}
    if isinstance(value, list):
        return [shape(v) for v in value[:10]]
    if isinstance(value, str) and not re.fullmatch(r'[A-Za-z][A-Za-z _/().-]{0,30}|(?:[a-z]+|\d{1,3}[a-z]{0,6})(?:[ _-](?:[a-z]+|\d{1,3}[a-z]{0,6})){0,3}|\d{4}-\d\d-\d\d[T ][\d:.+Z-]*|-?[\d.]{1,12}%?', value):
        return f'<text, {len(value)} characters>'
    return value


def show(found):
    print(json.dumps(found, ensure_ascii=False, indent=2))


def attempt(read):
    try:
        found = read()
        return (found, None) if found else (None, None)
    except readers.Skipped:
        return None, None
    except readers.ReadError as exc:
        return None, REASONS.get(exc.code, exc.code)
    except Exception:  # one changed response must not hide the other contracts
        return None, REASONS['failed']


def _parse(path):
    from hermes_yaml import safe_load

    text = sys.stdin.read() if path == '-' else Path(path).read_text(encoding='utf-8')
    raw = safe_load(text)
    if isinstance(raw, dict) and 'contracts' in raw:
        raw = raw['contracts']
    return raw if isinstance(raw, list) else [raw]


def _line(windows):
    return ', '.join(f"{w['label']} {'?' if w['remaining'] is None else format(w['remaining'], '.1f')}%" for w in windows)


LABELS_ONLY = {'id', 'name', 'enabled', 'rates'}


def _amend(raw, saved):
    """A block with nothing but labels changes those of the saved one. Anything else replaces it, so a key never follows to a new address."""
    known = {c['id']: c for c in saved if isinstance(c, dict) and 'id' in c}
    def full(c):
        if not (isinstance(c, dict) and isinstance(c.get('id'), str) and set(c) <= LABELS_ONLY):
            return c
        c = {**known.get(c['id'], {}), **c}
        if c.get('enabled') is False or 'source' in c or 'preset' in c:
            return c
        return {**c, 'preset': c['id']} if c['id'] in PRESETS else {**c, 'source': 'hermes', 'provider': c['id']}  # one that is read automatically
    return [full(c) for c in raw]


def _contribute(source, rows, send):
    now = readers.now_iso()
    try:
        # YAML turns an unquoted time into a datetime; the service expects text.
        rows = json.loads(json.dumps([{'fetched': now, **c} if isinstance(c, dict) else c for c in rows], default=lambda v: v.isoformat()))
        print(f"stored {send(source, rows)['accepted']} from {source}; Limit Timer shows them within two minutes")
        return 0
    except (ValueError, AttributeError) as exc:
        print('problem ', exc)
        return 1


def _announce(args, get, save, current):
    now, saved = datetime.now(timezone.utc).isoformat(), get('announced_resets') or []
    if args.action == 'unannounce':
        kept = [a for a in saved if not (isinstance(a, dict) and a.get('for') == args.for_)]
        save('announced_resets', kept)
        print(f'removed {len(saved) - len(kept)}')
        return 0 if len(kept) < len(saved) else 1
    entry = {k: v for k, v in (('for', args.for_), ('at', args.at), ('windows', args.window), ('note', args.note), ('url', args.url)) if v}
    try:
        found = contracts.announcement(entry)
    except ValueError as exc:
        print('problem ', exc)
        return 1
    if found['at'] <= now:
        print('problem  that time has already passed')
        return 1
    if why := contracts.unmatched(found, current()):
        print('problem ', why)
        return 1
    # Past entries do nothing; drop them here so the setting does not grow.
    past = [a for a in contracts.announcements(saved)[0] if a['at'] <= now]
    kept = [a for a in saved if not any(contracts.announcements([a])[0] == [p] for p in past)]
    save('announced_resets', [a for a in kept if a != entry] + [entry])
    print(f"saved: {args.for_} resets {', '.join(found['windows']) or 'every window'} at {found['at']}")
    return 0


def run(args, get, save, current=list, send=None, given=list):
    """Exit code. *get* reads a setting by name, *save* writes one, *current* lists the contracts shown now,
    *send* stores contributed ones and *given* lists them."""
    if args.action in ('announce', 'unannounce'):
        return _announce(args, get, save, current)
    saved = get('contracts') or []
    if args.action == 'list':
        jobs, problems = contracts.plan(saved, explicit=True)
        announced, more = contracts.announcements(get('announced_resets'))
        problems = problems + more
        for key, job in jobs.items():
            found, error = attempt(job.read)
            if found or error and job.configured:
                rows = _line(found['windows']) if found else error
                print(f"{key}{'' if job.configured else '  (automatic)'}  {job.name}: {rows}")
        for source, c in given():
            print(f"{c['id']}  (contributed by {source}, read {c['fetched']})  {c['name']}: {_line(c['windows'])}")
        for slug, rows in readers.accounts().items():
            for row in rows:
                print(f"login  provider: {slug}  account: {row['id']}  label: {row['label']}  state: {row['state']}")
        for a in announced:
            print(f"announced  for: {a['for']}  at: {a['at']}  windows: {', '.join(a['windows']) or 'all'}")
        for problem in problems:
            print('problem ', problem)
        return 1 if problems else 0
    if args.action == 'remove':
        kept = [c for c in saved if not (isinstance(c, dict) and c.get('id') == args.id)]
        if len(kept) == len(saved):
            print(f'no contract {args.id!r} in the settings')
            return 1
        save('contracts', kept)
        print(f'removed {args.id}')
        return 0
    try:
        raw = _parse(args.file)
    except OSError as exc:
        print(f'problem  cannot read {args.file}: {exc.strerror}')
        return 1
    except Exception as exc:  # the YAML library's own error, or a file that is not text
        print(f'problem  {args.file} is not valid YAML or JSON: {exc}')
        return 1
    if args.action == 'contribute':
        return _contribute(args.source, raw, send)
    # A new name needs no reading, and must not fail because the service asked to wait.
    unread = {c['id'] for c in raw if isinstance(c, dict) and isinstance(c.get('id'), str) and set(c) <= LABELS_ONLY} if args.action == 'add' else set()
    raw = _amend(raw, saved)
    blocks, problems = contracts.load(raw)
    for problem in problems:
        print('problem ', problem)
    failed = bool(problems)
    for block in blocks:
        if block.get('enabled') is False or block['id'] in unread:
            continue
        if getattr(args, 'shape', False) and block['source'] == 'http':
            body, error = attempt(lambda: web.fetch(block))
            show({'id': block['id'], 'error': error} if error else {'id': block['id'], 'response': shape(body)})
        found, error = attempt(lambda: contracts.read(block))
        if found and block['source'] == 'http' and all(w['remaining'] is None for w in found['windows']):
            error = 'no window had a number; see: check --shape'
            found = {**found, 'error': error}
        show(found or {'id': block['id'], 'error': error})
        failed = failed or bool(error)
    if failed:
        print('nothing was saved')
        return 1
    if args.action == 'add':
        ids = {c['id'] for c in raw}
        save('contracts', [c for c in saved if not (isinstance(c, dict) and c.get('id') in ids)] + raw)
        print('saved; the Limit Timer page shows it within a minute')
    return 0
