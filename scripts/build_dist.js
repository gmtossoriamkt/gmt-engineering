#!/usr/bin/env node
// Собирает папку dist без служебных и исходных файлов.
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(ROOT, process.argv[2] || 'dist');
const SKIP_TOP = new Set(['CLAUDE.md', 'README.md', 'content-plan.csv', 'factcheck', 'scripts', 'drafts', 'dist', 'node_modules', 'package.json', 'package-lock.json', '_og_tmp.html']);
const SKIP_EXT = /\.(md|py|pyc|bak|sh|log|tmp|csv)$/i;
const NEED = ['index.html', '404.html', 'robots.txt', 'sitemap.xml', 'yandex_a8a61f28343e64fc.html'];
if (OUT === ROOT || !OUT.startsWith(ROOT + path.sep)) throw new Error(`build_dist: каталог сборки должен быть внутри репозитория: ${OUT}`);
function shouldSkip(rel) {
  const parts = rel.split(/[\\/]+/);
  return parts.some(p => p.startsWith('.') || p === '__pycache__') || SKIP_TOP.has(parts[0]) || SKIP_EXT.test(parts.at(-1));
}
function walk(src, rel = '') {
  let count = 0, bytes = 0;
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const next = rel ? `${rel}/${ent.name}` : ent.name;
    if (shouldSkip(next)) continue;
    const from = path.join(src, ent.name), to = path.join(OUT, ...next.split('/'));
    if (ent.isDirectory()) { fs.mkdirSync(to, { recursive: true }); const r = walk(from, next); count += r.count; bytes += r.bytes; }
    else if (ent.isFile()) { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); count++; bytes += fs.statSync(to).size; }
  }
  return { count, bytes };
}
function build() {
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  const result = walk(ROOT);
  const missing = NEED.filter(p => !fs.existsSync(path.join(OUT, p)));
  if (missing.length) throw new Error(`build_dist: нет обязательных файлов: ${missing.join(', ')}`);
  const bad = [];
  function audit(dir, rel = '') {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = rel ? `${rel}/${ent.name}` : ent.name;
      if (shouldSkip(p)) bad.push(p);
      if (ent.isDirectory()) audit(path.join(dir, ent.name), p);
    }
  }
  audit(OUT);
  if (bad.length) throw new Error(`build_dist: в dist попало служебное: ${bad.join(', ')}`);
  console.log(`build_dist: ${result.count} файлов, ${(result.bytes / 1048576).toFixed(1)} МБ → ${path.relative(ROOT, OUT)}/`);
}
module.exports = { shouldSkip };
if (require.main === module) { try { build(); } catch (e) { console.error(e.message); process.exitCode = 1; } }
