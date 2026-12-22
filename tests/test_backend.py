import importlib.util
import io
import json
import sqlite3
import sys
import re
import tempfile
import threading
import time
import unittest
from contextlib import redirect_stdout
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('qlt', ROOT / '__init__.py', submodule_search_locations=[str(ROOT)])
qlt = importlib.util.module_from_spec(spec)
sys.modules['qlt'] = qlt
spec.loader.exec_module(qlt)
from qlt import cli, contracts, readers, spend, web  # noqa: E402
from qlt.service import Service, clean  # noqa: E402
from qlt.store import Store  # noqa: E402

NOW = 1_800_000_000
LOGINS, ACCOUNTS = readers.logins, readers.accounts


def iso(at):
    return datetime.fromtimestamp(at, timezone.utc).isoformat()


def contract(key='codex', left=50, fetched=NOW, reset=NOW + 3600, **extra):
    return dict(id=key, provider=key, name=key, plan=None, details=[], fetched=iso(fetched),
                windows=[dict(label='Weekly', remaining=left, reset=iso(reset), detail=None)], **extra)


class Backend(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.store = Store('x', lambda: sqlite3.connect(Path(folder.name) / 'data.db'))
        self.addCleanup(lambda: [t.join(5) for t in threading.enumerate() if t.name == 'quota-limit-timer'])
        self.jobs, self.now, self.asked = {}, NOW, []
        self.configured, self.problems = set(), []
        self.announced = []
        self.service = Service(self.store, plan=self.plan, clock=lambda: self.now, announced=lambda: self.announced)

    def plan(self, raw, explicit):
        self.asked.append(explicit)
        return {k: contracts.Job(read, k in self.configured, k) for k, read in self.jobs.items()}, self.problems

    def contracts(self):
        return {c['id']: c for c in self.service.snapshot(refresh=True, wait=5)['contracts']}

    def fail(self, code):
        def job():
            raise readers.ReadError(code)
        return job

    def test_failure_keeps_last_reading_and_logout_drops_it(self):
        self.jobs = {'codex': contract, 'never': self.fail('auth')}
        self.assertEqual(list(self.contracts()), ['codex'])  # never read: not shown as a contract
        self.jobs = {'codex': self.fail('network')}
        kept = self.contracts()['codex']
        self.assertEqual((kept['error'], kept['windows'][0]['remaining']), ('network', 50))
        self.jobs = {'codex': lambda: None}
        self.assertEqual(self.contracts(), {})

    def test_on_demand_provider_keeps_its_last_reading(self):
        def skip():
            raise readers.Skipped
        self.jobs = {'codex': contract}
        self.contracts()
        self.jobs = {'codex': skip}
        self.assertIsNone(self.contracts()['codex']['error'])

    def test_unexpected_reader_error_is_isolated(self):
        self.jobs = {'codex': contract, 'broken': lambda: 1 / 0}
        self.assertEqual(list(self.contracts()), ['codex'])

    def test_claude_is_listed_once(self):
        direct = 'claude-subscription-directsdk'
        self.jobs = {'anthropic': lambda: contract('anthropic'), direct: lambda: contract(direct)}
        self.assertEqual(list(self.contracts()), ['anthropic'])
        self.configured = {direct}
        self.assertEqual(len(self.contracts()), 2)

    def test_two_logins_stay_two_contracts(self):
        def login(left):
            return lambda: dict(contract('openai-codex', left))
        self.jobs = {'openai-codex:a': login(90), 'openai-codex:b': login(20), 'anthropic': lambda: contract('anthropic')}
        found = self.contracts()
        self.assertEqual({k: c['windows'][0]['remaining'] for k, c in found.items()}, {'openai-codex:a': 90, 'openai-codex:b': 20, 'anthropic': 50})
        self.assertEqual(found['openai-codex:b']['provider'], 'openai-codex')
        self.jobs['openai-codex:b'] = self.fail('network')
        self.assertEqual({k: c['error'] for k, c in self.contracts().items()}, {'openai-codex:a': None, 'openai-codex:b': 'network', 'anthropic': None})

    def test_configured_contract_is_visible_before_its_first_reading(self):
        self.jobs, self.configured, self.problems = {'mine': self.fail('key')}, {'mine'}, ['contracts[1]: x']
        found = self.contracts()['mine']
        self.assertEqual((found['error'], found['fetched'], found['windows']), ('key', None, []))
        self.assertEqual(self.service.snapshot()['problems'], ['contracts[1]: x'])
        self.assertEqual(self.store.record(self.service._merge(), NOW), 0)

    def test_announced_resets_reach_every_matching_contract_until_they_pass(self):
        self.jobs = {'codex': contract}
        self.service.contribute('bridge', [dict(contract('agy:Gemini'), provider='agy', resets=2)])
        self.announced = [dict(at=datetime.fromtimestamp(NOW + 60, timezone.utc), windows=['current week'], **{'for': who}) for who in ('codex', 'agy', 'x')]
        self.announced.append(dict(at='2026-01-01', **{'for': 'codex'}))
        found = self.contracts()
        for key in ('codex', 'agy:Gemini'):
            self.assertEqual([a['windows'] for a in found[key]['announced']], [['Weekly']])
        self.assertEqual(found['agy:Gemini']['resets'], 2)
        self.assertRegex(self.service.snapshot()['problems'][0], r'announced_resets\[3\].*offset')
        self.now += 61
        self.assertEqual(self.contracts()['codex']['announced'], [])

    def test_contribution_overrides_only_while_fresh(self):
        self.jobs = {'claude': lambda: contract('claude', 18)}
        self.service.contribute('bridge', [contract('claude', 17.8), contract('agy:Gemini', 84)])
        found = self.contracts()
        self.assertEqual((found['claude']['windows'][0]['remaining'], found['claude']['source']), (17.8, 'bridge'))
        self.now += 3600
        found = self.contracts()
        self.assertEqual(found['claude']['source'], None)
        self.assertIn('agy:Gemini', found)  # no other reading exists; its age is visible in `fetched`
        self.service.contribute('bridge', [])
        self.assertNotIn('agy:Gemini', self.contracts())

    def test_contribution_is_validated(self):
        good = contract()
        for source, rows in (('Bad Name', [good]), ('ok', {}), ('ok', [dict(good, fetched='2026-01-01')]),
                             ('ok', [contract(left=101)]), ('ok', [contract(left=True)]), ('ok', [contract(left=float('nan'))])):
            with self.assertRaises(ValueError):
                self.service.contribute(source, rows)
        self.service.contribute('ok', [dict(contract(), fetched='20270115T080000+0000')])
        self.assertEqual(self.contracts()['codex']['fetched'], '2027-01-15T08:00:00+00:00')  # a form Desktop can read
        self.service.contribute('ok', [contract(left=None, token='secret')])
        self.assertNotIn('token', self.contracts()['codex'])

    def test_history_gaps_spacing_and_expiry(self):
        self.assertEqual(self.store.record([contract(left=None), contract('b', fetched=NOW - 3600), contract('c', reset=NOW)], NOW), 0)
        self.assertEqual(self.store.record([contract()], NOW), 1)
        self.assertEqual(self.store.record([contract()], NOW + 60), 0)
        self.assertEqual(self.store.history(NOW), [dict(at=NOW, rows=[['codex', 'Weekly', 50, NOW + 3600]])])
        later = NOW + 15 * 86400
        self.store.record([contract(fetched=later, reset=later + 60)], later)
        self.assertEqual([s['at'] for s in self.store.history(later)], [later])

    def test_tokens_are_added_up_between_samples(self):
        def call(at, provider='codex', **usage):
            self.service.spent(dict(provider=provider, model='m', ended_at=at, usage=usage, response='secret'), 'default')
        for at in (NOW, NOW + 3600, NOW + 7200):
            self.store.record([contract(fetched=at, reset=NOW + 99999)], at)
        call(NOW - 5, input_tokens=9)
        call(NOW + 5, input_tokens=1, output_tokens=2, cache_read_tokens=3, cache_write_tokens=4)
        call(NOW + 9, input_tokens=1)
        call(NOW + 3700, provider='free', input_tokens=1)
        call(NOW + 9000, input_tokens=1)
        for broken in ({}, dict(usage=None), dict(provider='x', model='m', usage=dict(input_tokens='1'))):
            self.service.spent(broken, 'default')
        self.store.price(lambda row: None if row['provider'] == 'free' else 0.5, NOW)
        found = self.store.spend([s['at'] for s in self.store.history(NOW + 7200)])
        self.assertEqual(found['since'], NOW)  # counting is complete from the first sample on
        self.assertEqual([(r['from'], r['calls'], r['input'], r['output'], r['read'], r['write'], r['usd']) for r in found['rows']],
                         [(NOW, 2, 2, 2, 3, 4, 1.0), (NOW + 3600, 1, 1, 0, 0, 0, None)])
        self.store.price(lambda row: 0, NOW + 20 * 86400)
        self.assertEqual(self.store.spend([NOW, NOW + 3600]), {'since': NOW, 'rows': []})

    def test_a_busy_file_neither_delays_a_call_nor_loses_it(self):
        self.store.record([contract()], NOW)
        lock = self.store._connect()
        lock.execute('BEGIN IMMEDIATE')
        slow = threading.Thread(target=self.store.flush)  # a refresh that waits for the file with the usual timeout
        self.store._pending.append(dict(at=NOW + 2, provider='a', model='m', profile='p', input=1, output=0, read=0, write=0, tiers=[]))
        slow.start()
        time.sleep(0.05)
        before = time.monotonic()
        self.service.spent(dict(provider='a', model='m', ended_at=NOW + 1, usage=dict(input_tokens=7)), 'default')
        self.assertLess(time.monotonic() - before, 1)
        lock.rollback()
        lock.close()
        slow.join()
        self.assertEqual(sum(r['input'] for r in self.store.spend([NOW, NOW + 9])['rows']), 8)

    def test_an_older_reading_never_replaces_a_newer_one(self):
        self.store.save('', [contract(left=70, fetched=NOW + 10)], now=NOW + 20)
        self.store.save('', [contract(left=90)], now=NOW + 20)
        self.assertEqual(self.store.readings()['']['codex']['windows'][0]['remaining'], 70)

    def test_a_clock_that_was_ahead_blocks_nothing(self):
        self.now = NOW + 9 * 3600
        self.jobs = {'codex': lambda: contract(left=90, fetched=self.now, reset=NOW + 99999)}
        self.contracts()
        self.now = NOW
        self.jobs = {'codex': lambda: contract(left=40, reset=NOW + 99999)}
        self.service.snapshot(wait=5)  # the one-minute cache must not outlast the correction either
        self.assertEqual(self.contracts()['codex']['windows'][0]['remaining'], 40)
        self.assertEqual([s['at'] for s in self.store.history(NOW)], [NOW])

    def test_a_service_that_asks_to_wait_is_left_alone(self):
        asked = []
        def limited():
            asked.append(self.now)
            raise readers.ReadError('rate_limited')
        self.jobs = {'codex': contract}
        self.contracts()
        self.jobs = {'codex': limited}
        for _ in range(100):
            self.assertEqual(self.contracts()['codex']['error'], 'rate_limited')
            self.now += 120
        self.assertEqual([at - NOW for at in asked], [0, 1800, 5400])
        self.jobs = {'codex': lambda: contract(fetched=self.now)}
        self.now += 14400
        self.assertIsNone(self.contracts()['codex']['error'])

    def test_contributions_end_and_can_be_hidden(self):
        self.service.contribute('gone', [contract('a'), contract('b')])
        self.service._settings = lambda: [dict(id='b', enabled=False)]
        self.assertEqual(list(self.contracts()), ['a'])
        self.now += 15 * 86400
        self.assertEqual(self.contracts(), {})

    def test_an_announcement_that_changes_nothing_is_a_problem(self):
        self.jobs = {'codex': contract}
        self.contracts()
        at = iso(NOW + 60)
        self.announced = [dict(at=at, windows=['week'], **{'for': 'codex'}), dict(at=at, windows=['Session'], **{'for': 'codex'}), dict(at=at, **{'for': 'cdx'})]
        found = self.service.snapshot()['problems']
        self.assertEqual(len(found), 2)
        self.assertRegex(found[0] + found[1], "no window Session; known: Weekly.*'cdx'; known: codex")

    def test_only_a_person_asks_explicitly(self):
        self.service.record()
        self.contracts()
        self.assertEqual(self.asked, [False, True])

    def test_a_failed_price_lookup_is_not_repeated_at_once(self):
        row = dict(input=1, output=0, read=0, write=0, tiers=[], provider='openrouter', model='x/unknown')
        with patch.dict(spend._missed, clear=True), patch('agent.usage_pricing.estimate_usage_cost', side_effect=OSError) as ask:
            self.assertEqual([spend.price(row) for _ in range(3)], [None] * 3)
            self.assertEqual(ask.call_count, 1)

    def test_price_uses_the_makers_public_rate(self):
        row = dict(input=0, output=1_000_000, read=0, write=0, tiers=[])
        self.assertGreater(spend.price(dict(row, provider='claude-subscription-x', model='claude-opus-5-6[1m]')), 0)
        self.assertIsNone(spend.price(dict(row, provider='nobody', model='nothing')))

    def test_window_never_invents_a_balance(self):
        self.assertIsNone(readers.window('Weekly', None)['remaining'])
        self.assertIsNone(readers.window('Weekly', float('nan'))['remaining'])
        self.assertEqual(readers.window('Rolling window', 0)['label'], 'Session')
        self.assertIsNone(readers.window('Weekly', 1, datetime(2026, 1, 1))['reset'])


HTTP = {'id': 'x', 'source': 'http', 'url': 'https://api.example.com/u', 'key': 'X_KEY',
        'windows': [{'label': 'Weekly', 'used': 'limits[kind=weekly].used', 'limit': 'limits[kind=weekly].max', 'reset': 'at'}]}
BODY = {'limits': [{'kind': '5h', 'used': 1, 'max': 2}, {'kind': 'weekly', 'used': '30', 'max': 120}], 'at': 1_800_000_000_000}


class Contracts(unittest.TestCase):
    def setUp(self):
        for target, value in ((readers, dict(hermes_providers=lambda: {'openai-codex': 'Codex', 'opencode-go': 'Go'}, accounts=lambda: self.logins,
                                             read_hermes=lambda slug, name, explicit=False: readers.reading(slug, name, [readers.window('Weekly', 30)]))),
                              (web, dict(_key=lambda names: self.keys.get(next((n for n in names if n in self.keys), None)),
                                         _get=lambda url, block, key: self.respond(url)))):
            for name, new in value.items():
                self.enterContext(patch.object(target, name, new))
        self.enterContext(patch.object(readers, 'logins', lambda fresh=False: self.logins))
        self.logins, self.keys, self.respond = {}, {'X_KEY': 'secret'}, lambda url: BODY

    def rows(self, raw):
        jobs, problems = contracts.plan(raw)
        self.assertEqual(problems, [])
        return {k: found for k, job in jobs.items() if (found := job.read())}

    def two_logins(self):
        self.logins = {'openai-codex': [
            dict(id='aaaa', label='home', state='ready', windows=[dict(label='Weekly', used_percent=10, resets_at=None)]),
            dict(id='bbbb', label='work', state='ready', windows=[dict(label='Weekly', used_percent=80, resets_at=None)])]}

    def test_works_without_settings(self):
        self.assertEqual(list(self.rows([])), ['openai-codex', 'opencode-go'])

    def test_the_same_login_can_be_two_contracts(self):
        block = dict(source='hermes', provider='openai-codex')
        found = self.rows([dict(block, id='a', name='A'), dict(block, id='b', rates={'Session>Weekly': 16})])
        self.assertEqual(sorted(found), ['a', 'b', 'opencode-go'])
        self.assertEqual((found['a']['name'], found['a']['provider'], found['b']['rates']), ('A', 'openai-codex', {'Session>Weekly': 16}))
        self.assertEqual(found['a']['windows'], found['b']['windows'])

    def test_two_logins_are_separate_and_can_be_named(self):
        self.two_logins()
        found = self.rows([])
        self.assertEqual([found[k]['windows'][0]['remaining'] for k in ('openai-codex:aaaa', 'openai-codex:bbbb')], [90, 20])
        found = self.rows([dict(id='w', source='hermes', provider='openai-codex', account='work')])
        self.assertEqual(sorted(found), ['openai-codex:aaaa', 'opencode-go', 'w'])
        self.assertEqual(found['w']['windows'][0]['remaining'], 20)

    def test_a_login_keeps_its_id_when_its_token_is_renewed(self):
        def ids(slug, *logins):
            rows = [dict(slug=slug, usage=dict(accounts=[dict(id=i, label=label, state='ready', windows=[]) for i, label in logins]))]
            with patch.object(readers, '_model_rows', lambda: rows), patch.dict(readers.login_counts, clear=True):
                found = [r['id'] for r in ACCOUNTS()[slug]]
                self.assertEqual(readers.login_counts, {slug: 2})
            return found
        self.assertEqual(ids('anthropic', ('fp:1', 'home'), ('fp:2', 'work')), ids('anthropic', ('fp:3', 'home'), ('fp:4', 'work')))
        self.assertEqual(len(set(ids('anthropic', ('fp:1', 'same'), ('fp:2', 'same')))), 2)
        self.assertEqual(ids('openai-codex', ('codex:1', 'a'), ('codex:2', 'b')), ids('openai-codex', ('codex:1', 'x'), ('codex:2', 'y')))

    def test_a_login_is_never_guessed(self):
        self.two_logins()
        self.logins['openai-codex'][1]['label'] = 'home'
        for wanted in ('home', 'gone'):
            with self.assertRaises(readers.ReadError) as caught:
                readers.read_account('openai-codex', 'x', wanted)
            self.assertEqual(caught.exception.code, 'account')

    def test_hidden_contract_is_not_read(self):
        self.assertEqual(list(self.rows([dict(id='openai-codex', enabled=False)])), ['opencode-go'])

    def test_http(self):
        w = self.rows([HTTP])['x']['windows'][0]
        self.assertEqual((w['remaining'], w['reset'], w['detail']), (75, '2027-01-15T08:00:00+00:00', '30.00 / 120'))
        self.respond = lambda url: {'left': 0.25, 'in': 60}
        w = self.rows([dict(HTTP, windows=[dict(label='W', remaining='left', limit=1, reset_in='in')])])['x']['windows'][0]
        self.assertEqual((w['remaining'], bool(w['reset'])), (25, True))
        self.respond = lambda url: {'left': 'soon'}
        self.assertIsNone(self.rows([dict(HTTP, windows=[dict(label='W', remaining='left')])])['x']['windows'][0]['remaining'])

    def test_odd_numbers_are_unknown_not_a_balance(self):
        def one(body, **window):
            self.respond = lambda url: body
            return self.rows([dict(HTTP, windows=[dict(label='W', used='u', **window)])])['x']['windows'][0]
        self.assertIsNone(one(dict(u=50, max=-100), limit='max')['remaining'])
        self.assertIsNone(one(dict(u=50, s=1e15), reset_in='s')['reset'])
        self.assertEqual(one(dict(u=0.25, cap=80, cur='EUR'), limit=1, total='cap', unit='cur')['detail'], '20.00 / 80 EUR')

    def test_manual_resets(self):
        for answer, wanted in ((2, 2), ('3', 3), (0, 0), (None, None), (1.5, None)):
            self.respond = lambda url: dict(BODY, banked=answer)
            self.assertEqual(self.rows([dict(HTTP, resets='banked')])['x']['resets'], wanted)

    def test_http_failures(self):
        self.respond = lambda url: {}
        with self.assertRaises(readers.ReadError) as caught:
            contracts.read(HTTP)
        self.assertEqual(caught.exception.code, 'format')
        self.keys = {}
        with self.assertRaises(readers.ReadError) as caught:
            contracts.read(HTTP)
        self.assertEqual(caught.exception.code, 'key')

    def test_mistral_preset_and_second_account(self):
        def respond(url):
            if url.endswith('subscription'):
                raise readers.ReadError('failed')  # decoration only
            return dict(vibe_budget=dict(usage_percentage=25, initial_budget=80, currency='EUR', reset_at='2026-12-31T00:00:00Z', payg_enabled=True))
        self.respond = respond
        self.keys = {'MISTRAL_API_KEY': 'a', 'WORK': 'b'}
        found = self.rows([dict(id='m2', preset='mistral', key='WORK', name='Mistral work')])
        self.assertEqual((found['mistral']['windows'][0]['detail'], found['mistral']['details']), ('20.00 / 80 EUR', ['Vibe (monthly): pay-as-you-go']))
        self.assertEqual((found['m2']['name'], found['m2']['provider']), ('Mistral work', 'mistral'))

    def test_documented_examples_are_valid(self):
        from hermes_yaml import safe_load
        found = []
        for name in ('docs/REFERENCE.md', 'skills/add-contract/SKILL.md'):
            for text in re.findall(r'```yaml\n(.*?)```', (ROOT / name).read_text(encoding='utf-8'), re.S):
                block = safe_load(text)
                if 'requires_plugins' not in block:
                    found += block if isinstance(block, list) else [block]
        self.assertGreaterEqual(len(found), 6)
        for block in found:
            contracts.parse(block)

    def test_logins_are_not_listed_again_at_once(self):
        with patch.object(readers, '_none_at', None), patch.object(readers, 'accounts', side_effect=lambda: self.logins) as ask, patch.object(readers, 'logins', LOGINS):
            readers.logins(), readers.logins()
            self.assertEqual(ask.call_count, 1)
            self.two_logins()
            self.assertEqual(list(readers.logins(fresh=True)), ['openai-codex'])
            readers.logins()
            self.assertEqual(ask.call_count, 3)

    def test_bad_blocks_are_named_and_isolated(self):
        bad = [dict(HTTP, url='http://api.example.com'), dict(HTTP, key='sk-secret'), dict(HTTP, windows=[]), dict(HTTP, urll='x'),
               dict(HTTP, windows=[dict(label='W', used='a..b')]), dict(HTTP, windows=[dict(label='W', used='a', remaining='b')]),
               dict(id='h', source='hermes', provider='nobody'), dict(id='s', source='shell'), dict(source='http'), 'text',
               dict(HTTP, rates={'Session>Weekly': 0}), dict(HTTP, auth='Bearer'),
               dict(id='p', preset='mistral', url='https://billing.example.org/x'), dict(id='q', preset='mistral', urls={'a': 'http://localhost/x'}),
               dict(HTTP, url='https://:pw@api.example.com/u'), dict(HTTP, url='https://api.example.com/u\nX: 1'),
               dict(HTTP, windows=[dict(label='W', used='a', limit=float('inf'))]), dict(HTTP, source=[]), dict(id='l', preset=[])]
        blocks, problems = contracts.load([HTTP, *bad, HTTP])
        self.assertEqual((len(blocks), len(problems)), (1, len(bad) + 1))
        self.assertNotIn('sk-secret', str(problems))
        self.assertEqual(contracts.load({})[1], ['contracts must be a list'])

    def test_cli_saves_only_what_was_read(self):
        saved = [dict(id='old', enabled=False)]
        def run(action, block, **more):
            out = io.StringIO()
            with patch('sys.stdin', io.StringIO(json.dumps(block))), redirect_stdout(out):
                code = cli.run(type('A', (), dict(action=action, file='-', **more)), lambda key: saved, lambda key, rows: saved.__setitem__(slice(None), rows))
            return code, out.getvalue()
        self.assertEqual(run('add', dict(HTTP, key='UNSET'))[0], 1)
        self.assertEqual(len(saved), 1)
        with patch.object(web, '_get', lambda *_: {'limits': [{'kind': 'weekly', 'used': 'unknown', 'max': 120}]}):
            self.assertEqual(run('add', HTTP)[0], 1)
        self.assertEqual(len(saved), 1)
        self.assertEqual(run('check', HTTP, shape=True)[0], 0)
        self.assertEqual(len(saved), 1)
        self.assertEqual(run('add', HTTP)[0], 0)
        self.assertEqual(run('add', dict(HTTP, name='New'))[0], 0)
        self.assertEqual([c['id'] for c in saved], ['old', 'x'])
        self.assertEqual(saved[1]['name'], 'New')
        self.assertEqual(run('remove', {}, id='x')[0], 0)
        self.assertEqual(len(saved), 1)
        self.assertNotIn('me@example.com', json.dumps(cli.shape({'mail': 'me@example.com', 'n': 3})))
        self.assertEqual(cli.shape({'window': 'rolling_5h', 'id': 'a8f3kq92zz'}), {'window': 'rolling_5h', 'id': '<text, 10 characters>'})

    def test_cli_contributes_what_a_script_prints(self):
        sent = []
        def send(source, rows):
            sent.append((source, [clean(c) for c in rows]))
            return {'accepted': len(rows)}
        def run(text):
            out = io.StringIO()
            with tempfile.TemporaryDirectory() as folder, redirect_stdout(out):
                Path(folder, 'f').write_text(text, encoding='utf-8')
                return cli.run(type('A', (), dict(action='contribute', source='mine', file=str(Path(folder, 'f')))), lambda key: [], None, send=send), out.getvalue()
        code, _ = run('{id: a, windows: [{label: Weekly, remaining: 75, reset: 2026-12-28T00:00:00Z}]}')
        self.assertEqual((code, sent[0][0], sent[0][1][0]['windows'][0]['remaining']), (0, 'mine', 75))
        self.assertEqual(sent[0][1][0]['windows'][0]['reset'], '2026-12-28T00:00:00+00:00')
        self.assertIsNotNone(sent[0][1][0]['fetched'])
        self.assertEqual(run('[]')[0], 0)
        for bad, why in (('[{id: a, windows: [{label: Weekly, remaining: 175}]}]', 'remaining must be'), ('just text', 'needs an id')):
            code, said = run(bad)
            self.assertEqual(code, 1)
            self.assertIn(why, said)

    def test_cli_changes_only_the_name_when_nothing_else_is_given(self):
        saved = [{'id': 'a', 'source': 'http', 'url': 'https://a.example/x', 'key': 'A_KEY', 'windows': []}]
        self.assertEqual(cli._amend([{'id': 'a', 'name': 'B'}], saved), [{**saved[0], 'name': 'B'}])
        self.assertEqual(cli._amend([{'id': 'anthropic', 'name': 'B'}, {'id': 'mistral', 'name': 'M'}], []),
                         [{'id': 'anthropic', 'name': 'B', 'source': 'hermes', 'provider': 'anthropic'}, {'id': 'mistral', 'name': 'M', 'preset': 'mistral'}])
        moved = {'id': 'a', 'source': 'http', 'url': 'https://b.example/x'}
        self.assertEqual(cli._amend([moved], saved), [moved])  # the saved key must not go to a new address
        with patch('sys.stdin', io.StringIO('{id: openai-codex, name: B}')), redirect_stdout(said := io.StringIO()), patch.object(contracts, 'read', side_effect=AssertionError('read')):
            stored = []
            self.assertEqual(cli.run(type('A', (), dict(action='add', file='-')), lambda key: [], lambda key, rows: stored.extend(rows)), 0, said.getvalue())
        self.assertEqual(stored[0]['name'], 'B')
        self.assertEqual(cli._amend([{'id': 'n', 'enabled': False}, 'x', {'id': []}], saved), [{'id': 'n', 'enabled': False}, 'x', {'id': []}])

    def test_contributed_windows_use_the_common_names_and_are_listed(self):
        found = clean(dict(contract(), windows=[dict(label='5h', remaining=50, reset=None)]))
        self.assertEqual(found['windows'][0]['label'], 'Session')
        out = io.StringIO()
        with redirect_stdout(out), patch.object(readers, 'accounts', lambda: {}), patch.object(contracts, 'plan', lambda *a, **k: ({}, [])):
            cli.run(type('A', (), dict(action='list')), lambda key: [], None, given=lambda: [('mine', found)])
        self.assertIn('contributed by mine', out.getvalue())
        self.assertIn('Session 50.0%', out.getvalue())

    def test_cli_names_a_file_it_cannot_use(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, 'bad.yaml').write_text('id: [', encoding='utf-8')
            for name, wanted in (('none.yaml', 'cannot read'), ('bad.yaml', 'not valid YAML')):
                out = io.StringIO()
                with redirect_stdout(out):
                    self.assertEqual(cli.run(type('A', (), dict(action='check', file=str(Path(folder, name)))), lambda key: [], None), 1)
                self.assertIn(wanted, out.getvalue())

    def test_cli_list_reports_every_problem(self):
        settings = {'contracts': [], 'announced_resets': [{'for': 'x', 'at': 'soon'}]}
        out = io.StringIO()
        with patch.object(readers, 'read_hermes', side_effect=RuntimeError('secret')) as ask, redirect_stdout(out):
            code = cli.run(type('A', (), dict(action='list')), settings.get, None)
        self.assertEqual((code, ask.call_args.kwargs['explicit']), (1, True))
        self.assertIn('announced_resets[0]', out.getvalue())
        self.assertNotIn('secret', out.getvalue())

    def test_cli_announce(self):
        saved = {'announced_resets': [{'for': 'old', 'at': '2020-01-01T00:00Z'}]}
        def run(action, at=None, for_='openai-codex', window=()):
            with redirect_stdout(io.StringIO()):
                return cli.run(type('A', (), dict(action=action, for_=for_, at=at, window=list(window), note=None, url=None)), saved.get, saved.__setitem__, lambda: [contract('openai-codex')])
        for bad in ('2020-01-01T00:00Z', '2999-01-01T00:00', 'tomorrow'):
            self.assertEqual(run('announce', bad), 1)
        self.assertEqual(run('announce', '2999-01-01T00:00Z', for_='codex'), 1)
        self.assertEqual(run('announce', '2999-01-01T00:00Z', window=['Session']), 1)
        self.assertEqual(run('announce', '2999-01-01T00:00-08:00', window=['Weekly']), 0)
        self.assertEqual(run('announce', '2999-01-01T00:00-08:00', window=['Weekly']), 0)
        self.assertEqual(saved['announced_resets'], [{'for': 'openai-codex', 'at': '2999-01-01T00:00-08:00', 'windows': ['Weekly']}])
        self.assertEqual((run('unannounce'), run('unannounce')), (0, 1))


if __name__ == '__main__':
    unittest.main()
