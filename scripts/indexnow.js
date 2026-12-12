#!/usr/bin/env node
// Отправляет новые и изменённые публичные URL в IndexNow после выкладки сайта.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://gmt-engineering.ru', ENDPOINT = 'https://yandex.com/indexnow';
const skip = new Set(['404.html']);
function key() {
  const found = fs.readdirSync(ROOT).filter(n => /^[0-9a-f]{32}\.txt$/.test(n));
  if (found.length !== 1 || fs.readFileSync(path.join(ROOT, found[0]), 'utf8').trim() !== found[0].slice(0, -4)) throw new Error('indexnow: в корне должен быть ровно один файл ключа <32 hex>.txt с совпадающим содержимым');
  return found[0].slice(0, -4);
}
function urlOf(p) {
  if (skip.has(p) || !p.endsWith('.html')) return null;
  if (p === 'index.html') return `${SITE}/`;
  if (p.endsWith('/index.html')) return `${SITE}/${p.slice(0, -'index.html'.length)}`;
  return null;
}
function getUrls() { return [...fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]); }
function changed(oldRef, newRef) {
  const paths = execFileSync('git', ['diff', '--name-only', '--diff-filter=AMR', oldRef, newRef], { cwd: ROOT, encoding: 'utf8' }).trim().split(/\r?\n/).filter(Boolean);
  const sitemap = new Set(getUrls());
  return [...new Set(paths.map(urlOf).filter(u => u && sitemap.has(u)))];
}
async function send(urls, dry) {
  if (!urls.length) { console.log('indexnow: адресов для отправки нет'); return; }
  if (urls.some(u => !u.startsWith(`${SITE}/`))) throw new Error('indexnow: все адреса должны принадлежать gmt-engineering.ru');
  const k = key();
  console.log(`indexnow: ${urls.length} адрес(ов):\n  ${urls.join('\n  ')}`);
  if (dry) return;
  const resp = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify({ host: 'gmt-engineering.ru', key: k, keyLocation: `${SITE}/${k}.txt`, urlList: urls.slice(0, 10000) }), signal: AbortSignal.timeout(30000) });
  const body = await resp.text();
  console.log(`indexnow: ответ Яндекса ${resp.status}${body ? `: ${body.slice(0, 300)}` : ''}`);
  if (!resp.ok) process.exitCode = 1;
}
const args = process.argv.slice(2), dry = args.includes('--dry-run');
async function main() {
  const a = args.filter(x => x !== '--dry-run');
  if (a[0] === '--all') await send(getUrls(), dry);
  else if (a[0] === '--diff' && a.length === 3) await send(changed(a[1], a[2]), dry);
  else {
    const urls = a[0] === '--urls' ? a.slice(1).flatMap(x => x.split(/\s+/)).filter(Boolean) : a;
    if (!urls.length) throw new Error('Использование: node scripts/indexnow.js --all | --diff <old> <new> | <url...> [--dry-run]');
    await send(urls, dry);
  }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
