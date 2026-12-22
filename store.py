"""Last readings, hourly history and token counts in the plugin's own SQLite file.

History holds no names, plans or credentials; token counts hold no session or content."""
import atexit
import contextvars
import json
import sqlite3
import threading
import time
from bisect import bisect_right
from contextlib import closing
from datetime import datetime, timezone

KEEP_SECONDS = 14 * 86400
MIN_GAP_SECONDS = 1800
FRESH_SECONDS = 900
PRICE_SECONDS = 10
HOOK_WAIT_MS = 50


def epoch(value):
    try:
        date = datetime.fromisoformat(value)
    except (TypeError, ValueError):
        return None
    return int(date.timestamp()) if date.tzinfo else None


def fresh(contract, now):
    at = epoch(contract.get('fetched'))
    return at is not None and -60 <= now - at <= FRESH_SECONDS


def rows_of(contracts, now):
    """``[contract, label, remaining, reset]``. A failed or old reading is a gap, never a zero."""
    rows = []
    for contract in contracts:
        if contract.get('error') or not fresh(contract, now):
            continue
        for w in contract['windows']:
            reset = epoch(w['reset'])
            if w['remaining'] is not None and not (reset and reset <= now):
                rows.append([contract['id'], w['label'], round(w['remaining'], 2), reset])
    return rows


class Store:
    def __init__(self, plugin_id, connect=None):
        self.plugin_id = plugin_id
        self._connect = connect
        self._pending, self._pending_lock = [], threading.Lock()
        # The profile's home lives in context variables, which are gone when the process exits.
        atexit.register(contextvars.copy_context().run, self.flush)

    def _open(self, busy_ms=None):
        if self._connect:
            db = self._connect()
        else:
            from plugins.plugin_storage import plugin_db
            db = plugin_db(self.plugin_id)
        try:
            self._prepare(db, busy_ms)
        except BaseException:
            db.close()
            raise
        return closing(db)

    @staticmethod
    def _prepare(db, busy_ms):
        if busy_ms is not None:
            db.execute(f'PRAGMA busy_timeout = {int(busy_ms)}')
        db.execute('CREATE TABLE IF NOT EXISTS reading (source TEXT, id TEXT, body TEXT, PRIMARY KEY (source, id))')
        db.execute('CREATE TABLE IF NOT EXISTS sample (at INTEGER PRIMARY KEY, rows TEXT)')
        db.execute('CREATE TABLE IF NOT EXISTS spend (at REAL, provider TEXT, model TEXT, profile TEXT, input INTEGER, output INTEGER,'
                   ' read INTEGER, write INTEGER, tiers TEXT, usd REAL)')
        db.execute('CREATE TABLE IF NOT EXISTS started (at REAL)')

    def readings(self):
        """``{source: {id: contract}}``; the plugin's own source is the empty string."""
        found = {}
        with self._open() as db:
            for source, key, body in db.execute('SELECT source, id, body FROM reading'):
                found.setdefault(source, {})[key] = json.loads(body)
        return found

    def save(self, source, contracts, *, replace=False, now=None):
        ahead = datetime.fromtimestamp(int(now or time.time()) + 60, timezone.utc).isoformat()
        with self._open() as db, db:
            if replace:
                db.execute('DELETE FROM reading WHERE source = ?', (source,))
            # Another process may have stored a newer reading while this one was being fetched. A reading
            # from the future was stored while the clock was wrong and must not block the right ones.
            db.executemany('INSERT INTO reading VALUES (?, ?, ?) ON CONFLICT (source, id) DO UPDATE SET body = excluded.body'
                           " WHERE json_extract(excluded.body, '$.fetched') >= json_extract(body, '$.fetched')"
                           " OR json_extract(body, '$.fetched') > ?",
                           [(source, c['id'], json.dumps(c, ensure_ascii=False), ahead) for c in contracts])

    def forget(self, ids):
        with self._open() as db, db:
            db.executemany("DELETE FROM reading WHERE source = '' AND id = ?", [(i,) for i in ids])

    def record(self, contracts, now=None):
        now = int(now or time.time())
        rows = rows_of(contracts, now)
        if not rows:
            return 0
        with self._open() as db, db:
            # One statement, so two processes cannot both add a sample for the same half hour.
            added = db.execute('INSERT OR IGNORE INTO sample SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM sample WHERE at > ? AND at <= ?)',
                               (now, json.dumps(rows, ensure_ascii=False), now - MIN_GAP_SECONDS, now + 60)).rowcount
            db.execute('DELETE FROM sample WHERE at < ?', (now - KEEP_SECONDS,))
            # Token counts are complete from here on; an older database starts at its first call.
            db.execute('INSERT INTO started SELECT COALESCE((SELECT MIN(at) FROM spend), ?) WHERE NOT EXISTS (SELECT 1 FROM started)', (now,))
        return len(rows) if added else 0

    def history(self, now=None):
        now = int(now or time.time())
        with self._open() as db:
            return [{'at': at, 'rows': json.loads(rows)}
                    for at, rows in db.execute('SELECT at, rows FROM sample WHERE at BETWEEN ? AND ? ORDER BY at', (now - KEEP_SECONDS, now + 60))]

    def spent(self, row):
        """Called while a model call waits: give up on a busy file at once and store the row later."""
        with self._pending_lock:
            self._pending.append(row)
        self.flush(HOOK_WAIT_MS)

    def flush(self, busy_ms=None):
        # Never write while holding the lock: another thread's model call may be waiting to add its row.
        with self._pending_lock:
            rows, self._pending = self._pending, []
        if not rows:
            return
        fields = ('at', 'provider', 'model', 'profile', 'input', 'output', 'read', 'write')
        try:
            with self._open(busy_ms) as db, db:
                db.executemany('INSERT INTO spend (at, provider, model, profile, input, output, read, write, tiers) VALUES (?,?,?,?,?,?,?,?,?)',
                               [(*(r[k] for k in fields), json.dumps(r['tiers'])) for r in rows])
        except sqlite3.OperationalError:
            with self._pending_lock:
                self._pending = (rows + self._pending)[-10000:]

    def price(self, price, now=None):
        """Fill in missing prices, newest first, for a few seconds at most; the rest waits for the next refresh."""
        self.flush()
        fields = ('provider', 'model', 'input', 'output', 'read', 'write', 'tiers')
        found, until = [], time.monotonic() + PRICE_SECONDS
        with self._open() as db:
            for key, at, *r in db.execute(f"SELECT rowid, at, {', '.join(fields)} FROM spend WHERE usd IS NULL ORDER BY at DESC").fetchall():
                if time.monotonic() > until:
                    break
                usd = price({**dict(zip(fields, r)), 'tiers': json.loads(r[-1])})
                if usd is not None:
                    found.append((usd, key, at))
            with db:
                db.executemany('UPDATE spend SET usd = ? WHERE rowid = ? AND at = ?', found)
                db.execute('DELETE FROM spend WHERE at < ?', (int(now or time.time()) - KEEP_SECONDS,))

    def spend(self, times):
        """Token counts between the history samples at *times*, complete from ``since``; ``usd`` is None if any call has no price."""
        found = {}
        self.flush()
        with self._open() as db:
            since = db.execute('SELECT MIN(at) FROM started').fetchone()[0]
            for at, *key, a, b, c, d, usd in db.execute(
                    'SELECT at, provider, model, profile, input, output, read, write, usd FROM spend ORDER BY at'):
                i = bisect_right(times, at)
                if not 0 < i < len(times):
                    continue
                row = found.setdefault((i, *key), {'from': times[i - 1], 'to': times[i], **dict(zip(('provider', 'model', 'profile'), key)),
                                                   'calls': 0, 'input': 0, 'output': 0, 'read': 0, 'write': 0, 'usd': 0.0})
                for k, n in (('calls', 1), ('input', a), ('output', b), ('read', c), ('write', d)):
                    row[k] += n
                row['usd'] = None if usd is None or row['usd'] is None else row['usd'] + usd
        return {'since': since, 'rows': list(found.values())}
