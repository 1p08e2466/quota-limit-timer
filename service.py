"""The snapshot every consumer shares: cached, refreshed in the background, merged with contributions."""
import contextvars
import logging
import math
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor

from . import contracts, readers, spend
from .store import KEEP_SECONDS, epoch, fresh

log = logging.getLogger(__name__)
API = 1
TTL_SECONDS = 60
MAX_WAIT_SECONDS = 25
# After a service said to wait: every request inside its waiting time may start that time again.
BACK_OFF_SECONDS = (1800, 3600, 7200, 14400)


def _text(value, limit=200):
    return value.strip()[:limit] if isinstance(value, str) and value.strip() else None


def clean(raw):
    """One contributed contract, reduced to the documented fields; ValueError when unusable."""
    if not isinstance(raw, dict) or not (key := _text(raw.get('id'), 120)):
        raise ValueError('each contract needs an id')
    if epoch(raw.get('fetched')) is None:
        raise ValueError('fetched must be an ISO time with an offset')
    windows = raw.get('windows')
    if not isinstance(windows, list) or len(windows) > 20:
        raise ValueError('windows must be a list of at most 20')
    rows = []
    for w in windows:
        if not isinstance(w, dict) or not (label := _text(w.get('label'), 60)):
            raise ValueError('each window needs a label')
        left, reset = w.get('remaining'), w.get('reset')
        if left is not None and (type(left) not in (int, float) or not math.isfinite(left) or not 0 <= left <= 100):
            raise ValueError('remaining must be 0 to 100, or null when unknown')
        if reset is not None and epoch(reset) is None:
            raise ValueError('reset must be an ISO time with an offset, or null')
        count = w.get('count')
        rows.append({'label': readers.LABELS.get(label.strip().lower(), label), 'remaining': left, 'reset': readers.iso(reset), 'detail': _text(w.get('detail')),
                     'count': count if type(count) is int and count >= 0 else None})
    rates = raw.get('rates') if isinstance(raw.get('rates'), dict) else {}
    details = raw.get('details') if isinstance(raw.get('details'), list) else []
    return {'id': key, 'provider': _text(raw.get('provider'), 120) or key, 'name': _text(raw.get('name'), 80) or key,
            'plan': _text(raw.get('plan'), 60), 'windows': rows, 'fetched': readers.iso(raw['fetched']),
            'rates': {str(k)[:120]: v for k, v in list(rates.items())[:10] if type(v) in (int, float) and 0 < v <= 366},
            'details': [d for x in details[:10] if (d := _text(x))], 'resets': readers.count(raw.get('resets'))}


class Service:
    def __init__(self, store, settings=lambda: None, plan=contracts.plan, clock=time.time, announced=lambda: None):
        self.store, self._settings, self._plan, self._clock, self._announced = store, settings, plan, clock, announced
        self._lock = threading.Lock()
        self._pricing = threading.Lock()
        self._done = threading.Event()
        self._done.set()
        self._at = 0.0
        self._errors, self._unread, self._problems = {}, [], []
        self._waiting = {}  # contract id -> (how often in a row, not before)

    def snapshot(self, refresh=False, wait=0):
        """Answer at once from the last reading; ``wait`` seconds lets a script block for the new one."""
        if refresh or not 0 <= self._clock() - self._at < TTL_SECONDS:
            self._start(refresh)
        if type(wait) in (int, float) and wait > 0:
            self._done.wait(min(wait, MAX_WAIT_SECONDS))
        announced, problems = contracts.announcements(self._announced())
        coming = [a for a in announced if epoch(a['at']) > self._clock()]
        rows = [{'resets': None, **c, 'logins': readers.login_counts.get(c['provider'], 1),
                 'announced': [{k: v for k, v in a.items() if k != 'for'} for a in coming if a['for'] in (c['id'], c['provider'])]}
                for c in self._merge()]
        refreshing = not self._done.is_set()
        if rows and not refreshing:
            problems += [f'announced_resets: {why}' for a in coming if (why := contracts.unmatched(a, rows))]
        return {'api': API, 'generated': readers.now_iso(), 'refreshing': refreshing,
                'contracts': rows, 'problems': self._problems + problems}

    def contribute(self, source, contracts):
        """Replace everything *source* contributed before. An id equal to a built-in one overrides it while fresh."""
        if not isinstance(source, str) or not re.fullmatch(r'[a-z0-9_-]{1,64}', source):
            raise ValueError('source must match [a-z0-9_-]{1,64}')
        if not isinstance(contracts, list) or len(contracts) > 50:
            raise ValueError('contracts must be a list of at most 50')
        rows = [clean(c) for c in contracts]
        self.store.save(source, rows, replace=True, now=self._clock())
        return {'accepted': len(rows)}

    def contributed(self):
        """What other programs stored, as (source, contract)."""
        return [(source, c) for source, rows in sorted(self.store.readings().items()) if source for c in rows.values()]

    def spent(self, kw, profile):
        """Hook: note one finished model call. It must never disturb the call."""
        try:
            if row := spend.call(kw, profile):
                self.store.spent(row)
        except Exception:
            log.debug('token count not stored', exc_info=True)

    def history(self):
        samples = self.store.history()
        return {'samples': samples, 'spend': self.store.spend([s['at'] for s in samples])}

    def record(self):
        """Idle task: refresh, then log one history sample."""
        self._start(False)  # nobody asked, so providers read on demand only are left alone
        self._done.wait(MAX_WAIT_SECONDS)
        return f'{self.store.record(self._merge(), self._clock())} windows recorded'

    def _merge(self):
        now, found, hidden = self._clock(), self.store.readings(), contracts.hidden(self._settings())
        own = found.pop('', {})
        merged = {key: {**c, 'source': None, 'error': self._errors.get(key)} for key, c in own.items()}
        for c in self._unread:
            merged.setdefault(c['id'], c)
        for source, rows in sorted(found.items()):
            for key, c in rows.items():
                # Its plugin may be gone; a contribution nobody renews ends with the history.
                if now - epoch(c['fetched']) < KEEP_SECONDS and (key not in merged or fresh(c, now)):
                    merged[key] = {**c, 'source': source, 'error': None}
        return sorted((c for key, c in merged.items() if key not in hidden), key=lambda c: (c['name'].lower(), c['id']))

    def _start(self, explicit):
        with self._lock:
            if not self._done.is_set():
                return
            self._done.clear()
        # The agent's secret and home scope lives in context variables; a bare thread would lose it.
        context = contextvars.copy_context()
        try:
            threading.Thread(target=context.run, args=(self._refresh, explicit), daemon=True,
                             name='quota-limit-timer').start()
        except RuntimeError:
            self._done.set()
            raise

    def _refresh(self, explicit):
        try:
            jobs, problems = self._plan(self._settings(), explicit)
            with ThreadPoolExecutor(max_workers=6) as pool:
                futures = {key: pool.submit(contextvars.copy_context().run, self._read, key, job.read)
                           for key, job in jobs.items()}
                results = {key: future.result() for key, future in futures.items()}
            known = set(self.store.readings().get('', {}))
            # A reader names the provider; the job's key is what tells two logins of it apart.
            good = [{**c, 'id': key} for key, (c, _) in results.items() if c]
            # Both Claude routes can describe one subscription; the direct sign-in wins.
            if any(c['id'] == 'anthropic' for c in good):
                good = [c for c in good if jobs[c['id']].configured or not c['id'].startswith('claude-subscription-')]
            kept = {c['id'] for c in good}
            # A failure keeps the last reading with its age. Only a provider that is no longer
            # configured (or lost to the rule above) is dropped.
            self.store.forget(known - kept - {key for key, (_, error) in results.items() if error is not None})
            self.store.save('', good, now=self._clock())
            self._errors = {key: error for key, (_, error) in results.items() if error}
            # A contract the user wrote stays visible with its reason even if it was never read.
            self._unread = [{'id': key, 'provider': key, 'name': jobs[key].name, 'plan': None, 'windows': [], 'details': [],
                             'fetched': None, 'source': None, 'error': error}
                            for key, error in self._errors.items() if jobs[key].configured]
            self._problems = problems
            self._at = self._clock()
            self.store.record(self._merge(), self._clock())
        except Exception:
            log.warning('quota refresh failed', exc_info=True)
        finally:
            self._done.set()
        # Last, because a price lookup may use the network and must not hold up the balances.
        if self._pricing.acquire(blocking=False):
            try:
                self.store.price(spend.price, self._clock())
            except Exception:
                log.debug('token counts not priced', exc_info=True)
            finally:
                self._pricing.release()

    def _read(self, key, job):
        times, until = self._waiting.get(key, (0, 0))
        if 0 < until - self._clock() <= BACK_OFF_SECONDS[-1]:
            return None, 'rate_limited'
        try:
            found = job()
            self._waiting.pop(key, None)
            return found, None
        except readers.Skipped:
            return None, ''
        except readers.ReadError as exc:
            if exc.code == 'rate_limited':
                self._waiting[key] = (times + 1, self._clock() + BACK_OFF_SECONDS[min(times, len(BACK_OFF_SECONDS) - 1)])
            return None, exc.code
        except Exception as exc:  # one changed response must not hide the other contracts
            log.debug('quota reader failed: %s', type(exc).__name__)
            return None, 'failed'
