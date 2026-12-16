#!/usr/bin/env node
// Создаёт страницу статьи на основе самой свежей опубликованной статьи.
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..'), SITE = 'https://gmt-engineering.ru';
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const text = s => String(s).replace(/<[^>]*>/g, '').replaceAll('&nbsp;', ' ').replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>');
function replaceOnce(src, re, replacement, label) { if (!re.test(src)) throw new Error(`new_article: в шаблоне не найден фрагмент: ${label}`); return src.replace(re, (...args) => typeof replacement === 'function' ? replacement(...args) : replacement); }
function latest(exclude) {
  return fs.readdirSync(path.join(ROOT, 'blog'), { withFileTypes: true }).filter(x => x.isDirectory()).map(x => {
    const slug = x.name, file = path.join(ROOT, 'blog', slug, 'index.html');
    if (slug === exclude || !fs.existsSync(file)) return null;
    const html = fs.readFileSync(file, 'utf8'), date = html.match(/"datePublished": "(\d{4}-\d{2}-\d{2})"/)?.[1];
    return date ? { date, file, slug } : null;
  }).filter(Boolean).sort((a,b) => b.date.localeCompare(a.date))[0];
}
function main() {
  const configPath = process.argv[2];
  if (!configPath) throw new Error('Использование: node scripts/new_article.js <config.json> [--template blog/<slug>/index.html]');
  const A = JSON.parse(fs.readFileSync(path.resolve(configPath), 'utf8').replace(/^\uFEFF/, ''));
  for (const k of ['slug','title','desc','card','h1','crumb','rubric','date','date_ru','read','cta_href','toc_btn','toc','related','faq','body']) if (A[k] === undefined) throw new Error(`new_article: нет поля ${k}`);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(A.slug)) throw new Error('new_article: slug должен состоять из латинских букв, цифр и дефисов');
  const ti = process.argv.indexOf('--template');
  const tpl = ti >= 0 ? path.resolve(ROOT, process.argv[ti + 1]) : latest(A.slug)?.file;
  if (!tpl || !fs.existsSync(tpl)) throw new Error('new_article: не найден шаблон статьи');
  const oldSlug = path.basename(path.dirname(tpl)), url = `${SITE}/blog/${A.slug}/`, og = `${SITE}/assets/og/${A.slug}.png`;
  let t = fs.readFileSync(tpl, 'utf8');
  // Ссылка на услугу относится к теме новой статьи, а не к шаблону.
  const services = {
    'proshivki':'Разработка прошивок', 'prikladnoe-po':'Прикладное ПО',
    'skhemotekhnika':'Схемотехника и платы', 'korpusa-prototipy':'Корпуса и прототипы',
    'dorabotka-pribora':'Доработка прибора', 'razrabotka-pribora':'Разработка прибора под ключ'
  };
  const key = A.cta_href.match(/^\/uslugi\/([^/]+)\//)?.[1];
  const service = Object.hasOwn(services, key) ? key : 'razrabotka-pribora';
  t = t.replace(/(<a class="article-service" [^>]*href=")[^"]+">[^<]*<\/a>/,
    (_, prefix) => prefix + '/uslugi/' + service + '/">' + services[service] + ' →</a>');
  const subs = [
    [/<title>.*?<\/title>/s, `<title>${esc(A.title)}</title>`, 'title'],
    [/<meta name="description" content=".*?">/s, `<meta name="description" content="${esc(A.desc)}">`, 'description'],
    [/<link rel="canonical" href=".*?">/s, `<link rel="canonical" href="${url}">`, 'canonical'],
    [/<meta property="og:title" content=".*?">/s, `<meta property="og:title" content="${esc(A.h1)}">`, 'og:title'],
    [/<meta property="og:description" content=".*?">/s, `<meta property="og:description" content="${esc(A.card)}">`, 'og:description'],
    [/<meta property="og:url" content=".*?">/s, `<meta property="og:url" content="${url}">`, 'og:url'],
    [/<meta property="og:image" content=".*?">/s, `<meta property="og:image" content="${og}">`, 'og:image'],
    [/<meta name="twitter:image" content=".*?">/s, `<meta name="twitter:image" content="${og}">`, 'twitter:image'],
  ];
  for (const [re, val, name] of subs) t = replaceOnce(t, re, val, name);
  const faqLd = A.faq.map(([q,a]) => ({ '@type':'Question', name:q, acceptedAnswer:{ '@type':'Answer', text:text(a) } }));
  const ld = { '@context':'https://schema.org', '@graph': [
    { '@type':'TechArticle', headline:A.h1, description:A.desc, datePublished:A.date, dateModified:A.date_modified || A.date, inLanguage:'ru', mainEntityOfPage:url, image:og, author:{'@type':'Organization',name:'Инженерная команда ГМТ Инжиниринг'}, publisher:{'@type':'Organization',name:'ГМТ Инжиниринг',legalName:'ООО «Глобальные Медицинские Технологии»',url:`${SITE}/`} },
    { '@type':'BreadcrumbList', itemListElement:[{'@type':'ListItem',position:1,name:'Главная',item:`${SITE}/`},{'@type':'ListItem',position:2,name:'Блог',item:`${SITE}/blog/`},{'@type':'ListItem',position:3,name:A.crumb}] },
    { '@type':'FAQPage', mainEntity:faqLd }
  ] };
  t = replaceOnce(t,/(<script type="application\/ld\+json">\r?\n).*?(\r?\n<\/script>)/s,(_,a,b)=>a+JSON.stringify(ld)+b,'JSON-LD');
  t = replaceOnce(t,/(<a href="\/blog\/">Блог<\/a><span aria-hidden="true">\/<\/span><span>).*?(<\/span><\/nav>)/s,(_,a,b)=>a+esc(A.crumb)+b,'breadcrumb');
  t = replaceOnce(t,/<h1>.*?<\/h1>/s,`<h1>${esc(A.h1)}</h1>`,'H1');
  t = replaceOnce(t,/<div class="meta">.*?<\/div>/s,`<div class="meta"><span>${A.rubric}</span><span>${A.date_ru}</span><span>${A.read} минут</span><span>Инженерная команда ГМТ Инжиниринг</span></div>`,'meta');
  const faqHtml = '<div class="faq">\n' + A.faq.map(([q,a])=>`        <details><summary>${esc(q)}</summary><p>${a}</p></details>\n`).join('') + '      </div>';
  t = replaceOnce(t,/(<article class="prose">\r?\n).*?(\r?\n    <\/article>)/s,(_,a,b)=>a+A.body.replace('{FAQ}',faqHtml)+b,'article body');
  const toc = A.toc.map(([id,label])=>`        <li><a href="#${id}">${esc(label)}</a></li>\n`).join('');
  t = replaceOnce(t,/(<b>Содержание<\/b>\r?\n      <ol>\r?\n).*?(      <\/ol>\r?\n      <a class="btn btn-cta" href=")[^"]*(">).*?(<\/a>)/s,(_,a,b,c,d)=>a+toc+b+A.cta_href+c+esc(A.toc_btn)+d,'TOC');
  const related = A.related.map(([label,desc,href])=>`      <a href="${href}">${esc(label)}<span>${esc(desc)}</span></a>\n`).join('');
  t = replaceOnce(t,/(<div class="rel">\r?\n).*?(    <\/div>\r?\n  <\/section>)/s,(_,a,b)=>a+related+b,'related links');
  if (t.split('</head>')[0].includes(`/blog/${oldSlug}/`)) throw new Error(`new_article: в <head> остались ссылки на шаблон ${oldSlug}`);
  const out = path.join(ROOT,'blog',A.slug,'index.html'); fs.mkdirSync(path.dirname(out),{recursive:true}); fs.writeFileSync(out,t,'utf8');
  const len = text(A.body.replace('{FAQ}',faqHtml)).replace(/\s+/g,' ').length;
  console.log(`${A.slug}: шаблон ${oldSlug}; title ${A.title.length}, description ${A.desc.length}, текст ${len} знаков`);
  if (A.title.length>60 || A.desc.length>155) console.warn('ВНИМАНИЕ: title > 60 или description > 155 знаков');
}
try { main(); } catch(e) { console.error(e.message); process.exitCode=1; }
