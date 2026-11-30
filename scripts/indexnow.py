#!/usr/bin/env python3
"""Отправляет в Яндекс (протокол IndexNow) адреса новых и изменённых страниц, чтобы робот обошёл их сразу.

Использование:
    python3 scripts/indexnow.py --diff <старый_коммит> <новый_коммит>   # страницы, изменённые между коммитами
    python3 scripts/indexnow.py https://gmt-engineering.ru/blog/<slug>/ ...  # конкретные адреса
    python3 scripts/indexnow.py --all                                   # все адреса из sitemap.xml
    добавьте --dry-run, чтобы только показать список

Ключ — файл <ключ>.txt в корне сайта (содержимое = имя файла без .txt). Его нельзя удалять и переименовывать.
Вызывается из .github/workflows/deploy-dist.yml после того, как Timeweb выложил новую версию сайта.
"""
import glob, json, os, re, subprocess, sys, urllib.request

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://gmt-engineering.ru'
ENDPOINT = 'https://yandex.com/indexnow'
SKIP = {'404.html'}


def key():
    for f in glob.glob(os.path.join(REPO, '*.txt')):
        name = os.path.basename(f)[:-4]
        if re.fullmatch(r'[0-9a-f]{32}', name) and open(f).read().strip() == name:
            return name
    sys.exit('indexnow: нет файла ключа <32 hex>.txt в корне репозитория')


def url_of(path):
    if path in SKIP or not path.endswith('.html'):
        return None
    if path == 'index.html':
        return SITE + '/'
    if path.endswith('/index.html'):
        return f'{SITE}/{path[:-len("index.html")]}'
    return None  # служебные .html (yandex_*.html, шаблоны карточек) не отправляем


def changed(old, new):
    out = subprocess.run(['git', '-C', REPO, 'diff', '--name-only', '--diff-filter=AMR', old, new],
                         capture_output=True, text=True, check=True).stdout.split()
    sitemap = set(re.findall(r'<loc>([^<]+)</loc>', open(os.path.join(REPO, 'sitemap.xml'), encoding='utf-8').read()))
    urls = []
    for p in out:
        u = url_of(p)
        if u and u in sitemap and u not in urls:
            urls.append(u)
    return urls


def send(urls, dry=False):
    if not urls:
        print('indexnow: изменённых страниц нет — нечего отправлять')
        return
    k = key()
    body = {'host': SITE.split('//')[1], 'key': k, 'keyLocation': f'{SITE}/{k}.txt', 'urlList': urls[:10000]}
    print(f'indexnow: {len(urls)} адрес(ов):', *urls, sep='\n  ')
    if dry:
        return
    req = urllib.request.Request(ENDPOINT, data=json.dumps(body).encode(), method='POST',
                                 headers={'Content-Type': 'application/json; charset=utf-8'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            print(f'indexnow: ответ Яндекса {r.status}')
    except urllib.error.HTTPError as e:
        # 200/202 — принято; 400 — ошибка формата; 403 — ключ не найден на сайте; 422 — адреса не с этого хоста; 429 — слишком часто
        print(f'indexnow: ответ Яндекса {e.code}: {e.read().decode(errors="replace")[:300]}')
        sys.exit(1)


if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if x != '--dry-run']
    dry = '--dry-run' in sys.argv
    if not a:
        sys.exit(__doc__)
    if a[0] == '--diff' and len(a) == 3:
        send(changed(a[1], a[2]), dry)
    elif a[0] == '--all':
        send(re.findall(r'<loc>([^<]+)</loc>', open(os.path.join(REPO, 'sitemap.xml'), encoding='utf-8').read()), dry)
    else:
        bad = [u for u in a if not u.startswith(SITE + '/')]
        if bad:
            sys.exit(f'indexnow: адреса должны начинаться с {SITE}/: {bad}')
        send(a, dry)
