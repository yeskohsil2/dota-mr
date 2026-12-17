import argparse
import ipaddress
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import time
from http.client import HTTPConnection, HTTPException
from pathlib import Path
from urllib.parse import quote, urlsplit

ROOT = Path(__file__).resolve().parent
ENV = ROOT / '.env'
SAMPLE = ROOT / '.env.example'
LINE = re.compile(r'^\s*([A-Za-z_]\w*)\s*=\s*(.*)$')
USER = r'[A-Za-z][A-Za-z0-9_]{3,31}'


def read(path):
    if path.is_symlink():
        raise SystemExit('Символическая ссылка вместо файла конфигурации')
    d = {}
    for i, line in enumerate(path.read_text(encoding='utf-8').splitlines(), 1):
        if not line.strip() or line.lstrip().startswith('#'):
            continue
        m = LINE.fullmatch(line)
        if not m or m[1] in d:
            raise SystemExit(f'Проверьте строку {i} в {path.name}')
        v = re.split(r'\s+#', m[2], maxsplit=1)[0].strip()
        if len(v) >= 2 and v[0] == v[-1] and v[0] in "'\"":
            v = v[1:-1]
        d[m[1]] = v
    return d


def save(changes, prev):
    if ENV.is_symlink() or (ENV.exists() and read(ENV) != prev):
        raise SystemExit('.env изменился, повторите команду')
    src = ENV if ENV.exists() else SAMPLE
    lines = src.read_text(encoding='utf-8').splitlines()
    left = changes.copy()
    for i, line in enumerate(lines):
        m = LINE.fullmatch(line)
        if m and m[1] in left:
            lines[i] = m[1] + '=' + left.pop(m[1])
    lines.extend(k + '=' + v for k, v in left.items())
    fd, name = tempfile.mkstemp(prefix='.dm-env-', dir=ROOT)
    tmp = Path(name)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            f.write('\n'.join(lines) + '\n')
            f.flush()
            os.fsync(f.fileno())
        if ENV.exists():
            os.replace(tmp, ENV)
        else:
            os.link(tmp, ENV)
    finally:
        tmp.unlink(missing_ok=True)


def init():
    d = read(ENV if ENV.exists() else SAMPLE)
    changes = {}
    for k in ('JWT_KEY', 'HOOK_KEY', 'POSTGRES_PASSWORD'):
        if not d.get(k):
            if k == 'POSTGRES_PASSWORD' and d.get('DATABASE_URL') and 'CHANGE_ME' not in d['DATABASE_URL']:
                raise SystemExit('Укажите существующий POSTGRES_PASSWORD для DATABASE_URL')
            changes[k] = secrets.token_hex(32)
    if 'CHANGE_ME' in d.get('DATABASE_URL', ''):
        pw = changes.get('POSTGRES_PASSWORD') or d['POSTGRES_PASSWORD']
        changes['DATABASE_URL'] = d['DATABASE_URL'].replace('CHANGE_ME', quote(pw, safe=''))
    if changes or not ENV.exists():
        save(changes, d)
    ENV.chmod(0o600)
    print('.env готов. Заполните настройки Telegram, WEB_URL и TON по README.')


def check(d):
    bad = {k for k in read(SAMPLE) if k not in ('TRUST_PROXY','FREE_WITHDRAW') and not d.get(k)}
    def match(k, pattern):
        if not re.fullmatch(pattern, d.get(k, '')):
            bad.add(k)
    for k in ('BOT_NAME', 'SUPPORT', 'VAULT'):
        match(k, USER)
    for k in ('API_ID', 'ADM', 'XTR_RATE'):
        match(k, r'[1-9][0-9]*')
    if 'FREE_WITHDRAW' in d:
        match('FREE_WITHDRAW', '[01]')
    match('TRANSFER_CAP', r'[0-9]+')
    match('REGISTER_WEBHOOK', '[01]')
    match('BOT_TOKEN', r'[0-9]+:[A-Za-z0-9_-]{20,}')
    match('API_HASH', r'[a-fA-F0-9]{32}')
    match('SESSION_STRING', r'1[A-Za-z0-9+/_-]{340,}={0,2}')
    match('TON_ADDRESS', r'(?:0:[a-fA-F0-9]{64}|[EU]Q[\w-]{46})')
    match('HOOK_KEY', r'[A-Za-z0-9_-]{32,256}')
    if len(d.get('JWT_KEY','')) < 32 or d.get('JWT_KEY') == d.get('HOOK_KEY'):
        bad.add('JWT_KEY')
    try:
        u = urlsplit(d.get('WEB_URL',''))
        if u.scheme != 'https' or not u.hostname or u.hostname.endswith('.example') or u.username or u.path or u.query or u.fragment or u.port == 0:
            bad.add('WEB_URL')
    except ValueError:
        bad.add('WEB_URL')
    try:
        if not 0 < float(d.get('USD_RATE','')) < float('inf'):
            bad.add('USD_RATE')
    except ValueError:
        bad.add('USD_RATE')
    if d.get('TRUST_PROXY'):
        try:
            ipaddress.ip_address(d['TRUST_PROXY'])
        except ValueError:
            bad.add('TRUST_PROXY')
    pw = quote(d.get('POSTGRES_PASSWORD',''), safe='')
    if d.get('DATABASE_URL') != f'postgresql://market:{pw}@pg:5432/market':
        bad.add('DATABASE_URL')
    if d.get('REDIS_URL') != 'redis://rd:6379':
        bad.add('REDIS_URL')
    if bad:
        raise SystemExit('Проверьте поля .env — ' + ', '.join(sorted(bad)))


def compose(*args):
    env = os.environ.copy()
    for k in read(SAMPLE):
        env.pop(k, None)
    subprocess.run(['docker','compose','--env-file',str(ENV),*args], cwd=ROOT, env=env, check=True)


def health():
    c = HTTPConnection('127.0.0.1', 3000, timeout=3)
    try:
        c.request('GET', '/health')
        r = c.getresponse()
        if r.status == 200:
            return json.loads(r.read(4096)).get('ub') is True
    except (OSError, HTTPException, ValueError, AttributeError):
        pass
    finally:
        c.close()
    return None


def main():
    cli = argparse.ArgumentParser(description='Dota Market · запуск и диагностика')
    cli.add_argument('action', nargs='?', default='up', choices=['init','check','up','restart','status','stop','demo'])
    op = cli.parse_args().action
    if op == 'init':
        return init()
    if op == 'demo':
        return subprocess.run(['npm', 'exec', '--offline', '--', 'vite', 'apps/web', '--host', '127.0.0.1'], cwd=ROOT, check=True)
    if not ENV.exists():
        raise SystemExit('Сначала выполните python3 start.py init')
    if ENV.is_symlink():
        raise SystemExit('Используйте обычный файл .env')
    ENV.chmod(0o600)
    if op in ('check', 'up', 'restart'):
        check(read(ENV))
    if not shutil.which('docker'):
        raise SystemExit('Требуется Docker с Compose v2')
    if op == 'stop':
        return compose('stop')
    if op == 'status':
        compose('ps')
    else:
        compose('config','--quiet')
        if op == 'check':
            print('Поля .env и конфигурация Compose проверены локально')
            return
        if op == 'up':
            compose('build','api')
        extra = ['--force-recreate', 'api', 'ub'] if op == 'restart' else []
        compose('up', '-d', '--wait', '--wait-timeout', '180', *extra)
    end = time.monotonic() + (0 if op == 'status' else 120)
    while True:
        online = health()
        if online:
            print('API и юзербот отвечают')
            return
        if time.monotonic() >= end:
            raise SystemExit('API не отвечает' if online is None else 'API доступен. Юзербот ещё не подтвердил синхронизацию.')
        time.sleep(3)


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
    except (OSError, subprocess.CalledProcessError):
        sys.exit('Команда не выполнена. Проверьте права, зависимости и состояние сервисов.')
