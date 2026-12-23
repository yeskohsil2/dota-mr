import os
from datetime import datetime, timezone
from pathlib import Path
from subprocess import run
from tempfile import NamedTemporaryFile

def backup():
    os.chdir(Path(__file__).resolve().parents[1])
    root = Path.home() / 'dota-backups'
    root.mkdir(mode=0o700, exist_ok=True)
    pg = ['docker', 'compose', 'exec', '-T', 'pg']
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    dst = root / f'market-{stamp}.dump'
    with NamedTemporaryFile(dir=root) as f:
        run([*pg, 'pg_dump', '-U', 'market', '-d', 'market', '-Fc', '--no-owner'], stdout=f, check=True)
        f.seek(0)
        run([*pg, 'pg_restore', '--file=/dev/null'], stdin=f, check=True)
        if not os.fstat(f.fileno()).st_size:
            raise RuntimeError('Пустой архив')
        os.fsync(f.fileno())
        os.link(f.name, dst)
    print(dst)

if __name__ == '__main__':
    backup()
