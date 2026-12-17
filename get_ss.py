import argparse
import getpass
import json
import os
import re
import shutil
import subprocess
import sys
import warnings

from start import ROOT, ENV, USER, init, read, save

ERRORS = {
    'VAULT': 'Аккаунт не совпадает с VAULT. Проверьте username и телефон.',
    'SIGNUP': 'Нужен существующий Telegram-аккаунт.',
    'FLOOD': 'Telegram ограничил попытки входа. Повторите позже.',
    'PHONE_CODE_EXPIRED': 'Код устарел.',
    'PHONE_CODE_INVALID': 'Неверный код.',
    'PASSWORD_HASH_INVALID': 'Неверный пароль 2FA.',
    'PHONE_NUMBER_INVALID': 'Неверный номер телефона.',
    'API_ID_INVALID': 'Проверьте API_ID и API_HASH на my.telegram.org.',
    'LOGIN': 'Вход не выполнен. Проверьте подключение и настройки Telegram.',
}
PROMPTS = {'phone': 'Телефон VAULT с кодом страны (+...) ', 'code': 'Код Telegram ', 'password': 'Пароль 2FA '}


def secret(prompt):
    with warnings.catch_warnings():
        warnings.simplefilter('error', getpass.GetPassWarning)
        return getpass.getpass(prompt)


def login(cfg):
    node = shutil.which('node')
    if not node:
        raise SystemExit('Установите Node.js 24 и выполните npm ci')
    env = {k: os.environ[k] for k in ('PATH', 'HOME', 'SystemRoot', 'TEMP', 'TMP') if k in os.environ}
    with subprocess.Popen([node, 'scripts/login.mjs'], cwd=ROOT, env=env, stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding='utf-8') as proc:
        try:
            for line in proc.stdout:
                if not line.startswith('DM:'):
                    continue
                msg = json.loads(line[3:])
                if 'error' in msg:
                    raise SystemExit(ERRORS.get(msg['error'], ERRORS['LOGIN']))
                if 'session' in msg:
                    ss = msg['session']
                    if not re.fullmatch(r'1[A-Za-z0-9+/]{340,}={0,2}', ss):
                        raise SystemExit('GramJS не создал действительную сессию')
                    return ss
                field = msg.get('field')
                if field == 'config':
                    v = cfg
                elif field in PROMPTS:
                    v = secret(PROMPTS[field])
                    if field == 'phone' and not re.fullmatch(r'\+[1-9][0-9]{6,14}', v):
                        raise SystemExit('Укажите телефон в международном формате без пробелов')
                    if not v:
                        raise SystemExit('Вход отменён')
                else:
                    raise SystemExit(ERRORS['LOGIN'])
                proc.stdin.write(json.dumps(v) + '\n')
                proc.stdin.flush()
            raise SystemExit('GramJS недоступен. Проверьте Node.js и выполните npm ci в корне проекта.')
        finally:
            proc.stdin.close()
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                proc.kill()


def main():
    cli = argparse.ArgumentParser(description='Создать локальную сессию GramJS для своего VAULT')
    cli.add_argument('--replace', action='store_true', help='заменить сохранённую сессию после успешного входа')
    args = cli.parse_args()
    if not sys.stdin.isatty() or not sys.stderr.isatty():
        raise SystemExit('Для входа нужен интерактивный терминал владельца аккаунта')
    if not ENV.exists():
        init()
    d = read(ENV)
    ENV.chmod(0o600)
    if d.get('SESSION_STRING') and not args.replace:
        raise SystemExit('Сессия уже сохранена. Для смены используйте --replace')
    vault = (d.get('VAULT') or input('Username аккаунта-хранилища ')).strip().lstrip('@')
    api = (d.get('API_ID') or input('API_ID ')).strip()
    key = (d.get('API_HASH') or secret('API_HASH ')).strip()
    if not re.fullmatch(USER, vault) or not re.fullmatch('[1-9][0-9]{0,9}', api) or not re.fullmatch('[0-9a-fA-F]{32}', key):
        raise SystemExit('Проверьте VAULT, API_ID и API_HASH')
    print(f'Вход в ваш аккаунт @{vault} через GramJS. Сессия сохранится только в локальном .env.')
    ss = login({'id': int(api), 'hash': key, 'vault': vault})
    save({'API_ID': api, 'API_HASH': key, 'VAULT': vault, 'SESSION_STRING': ss}, d)
    print('Сессия записана. Выполните python3 start.py check')


if __name__ == '__main__':
    try:
        main()
    except (EOFError, KeyboardInterrupt, getpass.GetPassWarning):
        sys.exit('Вход отменён')
    except (OSError, ValueError, subprocess.SubprocessError):
        sys.exit('Не удалось завершить вход. Проверьте установку GramJS и права на .env.')
