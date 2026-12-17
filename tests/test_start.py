import contextlib
import io
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import get_ss
import start


class Boot(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(dir=start.ROOT)
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.env = self.root / '.env'
        for module in (start, get_ss):
            for key, value in [('ROOT', self.root), ('ENV', self.env)]:
                p = patch.object(module, key, value)
                p.start()
                self.addCleanup(p.stop)
        shutil.copy(start.ROOT.parent / 'docker-compose.yml', self.root)
        out = contextlib.redirect_stdout(io.StringIO())
        self.output = out.__enter__()
        self.addCleanup(out.__exit__, None, None, None)
        start.init()

    def test_init(self):
        before = self.env.read_bytes()
        start.init()
        self.assertEqual(before, self.env.read_bytes())
        self.assertEqual(self.env.stat().st_mode & 0o777, 0o600)
        d = start.read(self.env)
        self.assertIn(d['POSTGRES_PASSWORD'], d['DATABASE_URL'])
        self.assertEqual(len({d[k] for k in ['JWT_KEY','HOOK_KEY','POSTGRES_PASSWORD']}), 3)
        with self.assertRaisesRegex(SystemExit, 'BOT_TOKEN'):
            start.check(d)
        self.assertNotIn(d['JWT_KEY'], self.output.getvalue())

    def test_change(self):
        prev = start.read(self.env)
        self.env.write_text(self.env.read_text().replace('VAULT=', 'VAULT=OtherAccount'))
        with self.assertRaises(SystemExit):
            start.save({'VAULT': 'TestVault'}, prev)
        self.assertEqual(start.read(self.env)['VAULT'], 'OtherAccount')

    def test_commands(self):
        with patch.object(start, 'check'), patch.object(start, 'compose') as compose, patch.object(start, 'health', return_value=True):
            for op in ('up', 'restart', 'status', 'stop'):
                with patch.object(sys, 'argv', ['start.py', op]):
                    start.main()
            args = [call.args for call in compose.call_args_list]
            self.assertIn(('build', 'api'), args)
            self.assertIn(('stop',), args)
            self.assertIn(('ps',), args)
            self.assertTrue(any('--force-recreate' in call for call in args))

    def test_login(self):
        scripts = self.root / 'scripts'
        scripts.mkdir()
        src = (self.root.parent / 'scripts/login.mjs').read_text()
        fake = """
TelegramClient.prototype.start=async function(opts){
  await opts.phoneNumber()
  await opts.phoneCode()
  await opts.password()
  this.session.setDC(2,'127.0.0.1',443)
  this.session.authKey={getKey:()=>Buffer.alloc(256,1)}
}
TelegramClient.prototype.invoke=async()=>true
TelegramClient.prototype.getMe=async()=>({username:'TestVault'})
"""
        (scripts / 'login.mjs').write_text(src.replace('let client',fake+'\nlet client'))
        cfg = {'VAULT':'TestVault','API_ID':'12345','API_HASH':'f'*32}
        start.save(cfg, start.read(self.env))
        answers = ['+1234567890','12345','private-password']
        with patch.object(sys.stdin,'isatty',return_value=True),patch.object(sys.stderr,'isatty',return_value=True),patch.object(sys,'argv',['get_ss.py']),patch.object(get_ss,'secret',side_effect=answers*2):
            get_ss.main()
            d = start.read(self.env)
            self.assertGreater(len(d['SESSION_STRING']),340)
            self.assertNotIn(d['SESSION_STRING'], self.output.getvalue())
            self.assertNotIn(answers[-1], self.output.getvalue())
            with self.assertRaisesRegex(SystemExit,'уже сохранена'):
                get_ss.main()
            start.save({'VAULT':'WrongVault'},d)
            before = self.env.read_bytes()
            with patch.object(sys,'argv',['get_ss.py','--replace']),self.assertRaisesRegex(SystemExit,'не совпадает'):
                get_ss.main()
            self.assertEqual(self.env.read_bytes(),before)
        start.save({'VAULT':'TestVault','WEB_URL':'https://market.example.org','BOT_NAME':'MarketBot','BOT_TOKEN':'123:'+'x'*35,'ADM':'123','SUPPORT':'Support','TON_ADDRESS':'0:'+'1'*64,'TON_KEY':'test'},start.read(self.env))
        d = start.read(self.env)
        self.assertEqual(d.pop('FREE_WITHDRAW'), '0')
        start.check(d)
        for flag in ('0', '1'):
            start.check({**d,'FREE_WITHDRAW':flag})
        with self.assertRaisesRegex(SystemExit,'FREE_WITHDRAW'):
            start.check({**d,'FREE_WITHDRAW':'true'})
        if shutil.which('docker'):
            start.compose('config','--quiet')


if __name__ == '__main__':
    unittest.main()
