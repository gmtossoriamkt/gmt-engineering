#!/usr/bin/env node
// Добавляет статью в блог, свежие статьи на главной и sitemap.xml.
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://gmt-engineering.ru';
const LABELS = { razrabotka: 'Разработка и испытания', po: 'Прошивки и ПО', sert: 'Сертификация и метрология', lokal: 'Локализация и госзакупки', eaes: 'ЕАЭС и экспорт', otrasli: 'Отрасли', trendy: 'Тренды' };
const MONTHS = 'января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ');
function read(p) { return fs.readFileSync(path.join(ROOT, p), 'utf8'); }
function write(p, s, dry) { if (!dry) fs.writeFileSync(path.join(ROOT, p), s, 'utf8'); }
function esc(s) { return s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;'); }
function arg(name) { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : null; }
function fail(s) { console.error(`add_blog_card: ${s}`); process.exit(1); }
const slug = arg('--slug'), tags = (arg('--tags') || '').trim().split(/\s+/).filter(Boolean), homeTitle = arg('--home-title'), homeDesc = arg('--home-desc'), dry = process.argv.includes('--dry-run');
if (!slug || !homeTitle || !homeDesc || !arg('--tags')) fail('использование: node scripts/add_blog_card.js --slug <slug> --tags <tag> --home-title "…" --home-desc "…"');
if (tags.length < 1 || tags.length > 2 || tags.some(t => !LABELS[t])) fail(`недопустимые --tags: ${tags.join(' ')}; используйте 1–2 значения из ${Object.keys(LABELS).join(', ')}`);
const page = read(`blog/${slug}/index.html`);
const h1 = page.match(/<h1>(.*?)<\/h1>/s)?.[1];
const meta = [...(page.match(/<div class="meta">(.*?)<\/div>/s)?.[1] || '').matchAll(/<span>(.*?)<\/span>/gs)].map(m => m[1]);
const card = page.match(/<meta property="og:description" content="(.*?)">/)?.[1];
const date = page.match(/"datePublished"\s*:\s*"(\d{4}-\d{2}-\d{2})"/)?.[1];
if (!h1 || meta.length < 3 || !card || !date) fail('страница статьи не содержит H1, meta, og:description или datePublished');
const rubric = meta[0], dateRu = meta[1], minutes = meta[2].match(/^\d+/)?.[0];
if (LABELS[tags[0]] !== rubric) fail(`первая рубрика ${tags[0]} должна соответствовать плашке «${LABELS[tags[0]]}», получено «${rubric}»`);
const url = `/blog/${slug}/`, blogPath = 'blog/index.html';
let blog = read(blogPath);
if (blog.includes(`href="${url}"`)) fail(`карточка ${url} уже есть в блоге`);
const cardHtml = `    <a class="post" href="${url}" data-tags="${tags.join(' ')}"><span class="rub">${rubric}</span><h2>${h1}</h2><p>${card}</p><span class="foot"><span>${dateRu} · ${minutes} мин</span><b>Читать →</b></span></a>\n`;
const insertAt = blog.indexOf('    <a class="post"');
if (insertAt < 0) fail('не найдено место карточек в blog/index.html');
blog = blog.slice(0, insertAt) + cardHtml + blog.slice(insertAt);
let home = read('index.html');
const homeCards = [...home.matchAll(/^      <a class="lpost".*?<\/a>\r?\n/gms)];
if (homeCards.length !== 3) fail(`ожидалось 3 карточки .lpost на главной, найдено ${homeCards.length}`);
const newHomeCard = `      <a class="lpost" href="${url}"><span class="rub">${rubric}</span><h3>${esc(homeTitle)}</h3><p>${esc(homeDesc)}</p><span class="foot"><span>${dateRu}</span><b>Читать →</b></span></a>\n`;
home = home.replace(homeCards[2][0], '').replace(homeCards[0][0], newHomeCard + homeCards[0][0]);
let sitemap = read('sitemap.xml');
const loc = `${SITE}${url}`;
if (sitemap.includes(`<loc>${loc}</loc>`)) fail(`${loc} уже есть в sitemap.xml`);
const blogUrlRe = new RegExp(`(<url><loc>${SITE.replaceAll('.', '\\.')}/blog/</loc><lastmod>)[^<]+(</lastmod></url>\\r?\\n)`);
if (!blogUrlRe.test(sitemap)) fail('в sitemap.xml не найдена запись /blog/');
sitemap = sitemap.replace(blogUrlRe, `$1${date}$2  <url><loc>${loc}</loc><lastmod>${date}</lastmod></url>\n`);
const homeUrlRe = new RegExp(`(<url><loc>${SITE.replaceAll('.', '\\.')}/</loc><lastmod>)[^<]+`);
if (!homeUrlRe.test(sitemap)) fail('в sitemap.xml не найдена запись главной страницы');
sitemap = sitemap.replace(homeUrlRe, `$1${date}`);
write(blogPath, blog, dry); write('index.html', home, dry); write('sitemap.xml', sitemap, dry);
console.log(`${dry ? '[dry-run] ' : ''}${url}: карточки блога и главной, sitemap (${date})`);
