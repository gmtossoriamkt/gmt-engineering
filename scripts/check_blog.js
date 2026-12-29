#!/usr/bin/env node
// Проверка страниц, карточек, sitemap и служебной сборки сайта ГМТ.
// node scripts/check_blog.js [--render] [/<url> ...]
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createReadStream } = require('node:fs');
const ROOT = path.resolve(__dirname, '..'), SITE = 'https://gmt-engineering.ru';
const LABELS = { razrabotka:'Разработка и испытания', po:'Прошивки и ПО', sert:'Сертификация и метрология', lokal:'Локализация и госзакупки', eaes:'ЕАЭС и экспорт', otrasli:'Отрасли', trendy:'Тренды' };
const errors=[];
const err=s=>errors.push(s);
function walk(dir, base='') {
  const out=[];
  for (const e of fs.readdirSync(dir,{withFileTypes:true})) {
    const rel=base?`${base}/${e.name}`:e.name;
    if (e.name.startsWith('.') || ['node_modules','dist'].includes(e.name)) continue;
    if (e.isDirectory()) out.push(...walk(path.join(dir,e.name),rel)); else out.push(rel);
  }
  return out;
}
function decode(s) { return s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|mdash|ndash|hellip|copy|reg);/gi,(_,x)=>{
  if(x[0]==='#') return String.fromCodePoint(x[1].toLowerCase()==='x'?parseInt(x.slice(2),16):parseInt(x.slice(1),10));
  return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:'\u00a0',mdash:'—',ndash:'–',hellip:'…',copy:'©',reg:'®'})[x.toLowerCase()]||_;
}); }
function plain(s) { return decode(s.replace(/<[^>]*>/g,'')).replace(/\s+/g,' ').trim(); }
const files=walk(ROOT), pages=files.filter(p=>p.endsWith('/index.html')||p==='index.html').map(p=>path.join(ROOT,p));
const articles=files.filter(p=>/^blog\/[^/]+\/index\.html$/.test(p)).map(p=>path.join(ROOT,p));
function rel(f){return path.relative(ROOT,f).replaceAll('\\','/');}
function pageUrl(f){const d=path.posix.dirname(rel(f));return `${SITE}/${d==='.'?'':`${d}/`}`;}
function exists(urlPath){const clean=urlPath.split(/[?#]/)[0].replace(/^\//,'');const candidate=path.join(ROOT,clean);return fs.existsSync(candidate)||fs.existsSync(path.join(candidate,'index.html'));}
const artDates=new Map();
for(const file of pages){
  const t=fs.readFileSync(file,'utf8'), r=rel(file), url=pageUrl(file);
  if ((t.match(/class="skip-link" href="#main-content"/g)||[]).length!==1 ||
      (t.match(/id="main-content"/g)||[]).length!==1 ||
      !/<main\b[^>]*id="main-content"[^>]*tabindex="-1"/.test(t) ||
      !/<body>\s*<a class="skip-link" href="#main-content">Перейти к содержимому<\/a>/.test(t)) err(`${r}: нет первого клавиатурного перехода к main`);
  for(const m of t.matchAll(/(?:href|content|src)="(?:https:\/\/gmt-engineering\.ru)?(\/[^"]*)"/g)) if(!exists(m[1])) err(`${r}: битая ссылка ${m[1]}`);
  if(/<meta[^>]+name=["']robots["'][^>]+noindex/i.test(t)||/noindex/i.test(t)) err(`${r}: meta noindex`);
  const canonical=t.match(/<link rel="canonical" href="([^"]+)"/);
  if(!canonical||canonical[1]!==url) err(`${r}: canonical ${canonical?.[1]||'отсутствует'} ≠ ${url}`);
  const ogUrl=t.match(/<meta property="og:url" content="([^"]+)"/);
  if(ogUrl&&ogUrl[1]!==url) err(`${r}: og:url ${ogUrl[1]} ≠ ${url}`);
  const withoutWrapped=t.replace(/<div class="tbl">\s*<table/g,'');
  if(/<table\b/i.test(withoutWrapped)) err(`${r}: <table> без обёртки <div class="tbl">`);
  const graphs=[];
  for(const m of t.matchAll(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/g)){
    try {const d=JSON.parse(m[1]);graphs.push(...(d['@graph']||[d]));}catch(e){err(`${r}: JSON-LD не парсится: ${e.message}`);}
  }
  // The canonical homepage declares its site name; civilian service providers reference the same real organization.
  const orgId=SITE+'/#organization';
  if(r==='index.html'){
    const web=graphs.filter(g=>g['@type']==='WebSite'), org=graphs.find(g=>g['@type']==='Organization');
    if(web.length!==1||web[0].name!=='ГМТ Инжиниринг'||web[0].url!==SITE+'/'||web[0]['@id']!==SITE+'/#website'||web[0].publisher?.['@id']!==orgId||org?.['@id']!==orgId)err('index.html: WebSite не связан с существующей Organization');
  }
  const civilianServices=["uslugi/razrabotka-pribora/index.html","uslugi/skhemotekhnika/index.html","uslugi/proshivki/index.html","uslugi/prikladnoe-po/index.html","uslugi/po-dlya-laboratornyh-priborov/index.html","uslugi/korpusa-prototipy/index.html","uslugi/dorabotka-pribora/index.html","otrasli/medicinskie-pribory/index.html","otrasli/promyshlennost/index.html","otrasli/laboratornoe-oborudovanie/index.html","otrasli/energetika-kipia/index.html","otrasli/iot/index.html","otrasli/agro-ekologiya/index.html","pribory/datchiki/index.html","pribory/kontrollery/index.html","pribory/analizatory/index.html"];
  if(civilianServices.includes(r)){
    const provider=graphs.find(g=>g['@type']==='Service')?.provider;
    if(provider?.['@type']!=='Organization'||provider?.['@id']!==orgId||provider?.url!==SITE+'/'||provider?.name!=='ГМТ Инжиниринг')err(r+': Service не ссылается на общую организацию');
  }
  if(r==='uslugi/po-dlya-laboratornyh-priborov/index.html'){
    const h1=plain(t.match(/<h1>([\s\S]*?)<\/h1>/)?.[1]||''),service=graphs.find(g=>g['@type']==='Service');
    const title=plain(t.match(/<title>([\s\S]*?)<\/title>/)?.[1]||''),desc=decode(t.match(/<meta name="description" content="([^"]*)"/)?.[1]||'');
    if(service?.name!==h1||service?.url!==url||!title||title.length>60||!desc||desc.length>155||/<form\b/i.test(t)||t.includes('/otrasli/spetstehnika/'))err(r+': invalid civilian software landing metadata or duplicate form');
    const actual=[...t.matchAll(/<details><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)].map(m=>[plain(m[1]),plain(m[2])]);
    const structured=graphs.find(g=>g['@type']==='FAQPage')?.mainEntity?.map(q=>[q.name,q.acceptedAnswer.text])||[];
    if(actual.length!==6||JSON.stringify(actual)!==JSON.stringify(structured))err(r+': visible FAQ and FAQPage answers mismatch');
  }
  for(const g of graphs.filter(g=>g['@type']==='DefinedTermSet')){
    const visible=[...t.matchAll(/<div class="term" id="([^"]+)">\s*<dt>([\s\S]*?)<\/dt>/g)].map(m=>url+'#'+m[1]+' '+plain(m[2])).sort();
    const structured=(g.hasDefinedTerm||[]).map(term=>term.url+' '+term.name).sort();
    if(!visible.length||new Set(visible).size!==visible.length||JSON.stringify(visible)!==JSON.stringify(structured))err(`${r}: DefinedTermSet не соответствует видимым определениям и якорям`);
  }
  const visibleFaq=[...t.matchAll(/<summary>([\s\S]*?)<\/summary>/g)].map(m=>plain(m[1]));
  for(const g of graphs.filter(g=>g['@type']==='FAQPage')) if(JSON.stringify(g.mainEntity?.map(q=>q.name)||[])!==JSON.stringify(visibleFaq)) err(`${r}: FAQPage в JSON-LD не совпадает с видимым FAQ`);
  if(articles.includes(file)){
    const slug=path.basename(path.dirname(file)), h1=plain(t.match(/<h1>([\s\S]*?)<\/h1>/)?.[1]||'');
    const ta=graphs.find(g=>g['@type']==='TechArticle');
    if(!ta) err(`${r}: нет TechArticle`);
    else {
      if(ta.image!==`${SITE}/assets/og/${slug}.png`) err(`${r}: в TechArticle нет image для обложки`);
      if(ta.headline!==h1) err(`${r}: headline ≠ H1`);
      const dp=ta.datePublished||'', dm=ta.dateModified||'';
      if(!/^\d{4}-\d{2}-\d{2}$/.test(dp)||!/^\d{4}-\d{2}-\d{2}$/.test(dm)||dm<dp) err(`${r}: даты TechArticle ${dp} / ${dm}`);
      artDates.set(slug,dp);
    }
    if(!graphs.some(g=>g['@type']==='FAQPage')) err(`${r}: нет FAQPage в JSON-LD`);
    const title=plain(t.match(/<title>([\s\S]*?)<\/title>/)?.[1]||''), desc=decode(t.match(/<meta name="description" content="([^"]*)"/)?.[1]||'');
    if(title.length>60) err(`${r}: title ${title.length} > 60`);
    if(desc.length>155) err(`${r}: description ${desc.length} > 155`);
    if(!t.includes(`<meta property="og:image" content="${SITE}/assets/og/${slug}.png">`)) err(`${r}: og:image должен ссылаться на обложку ${slug}.png`);
    const image=path.join(ROOT,'assets','og',`${slug}.png`);
    if(!fs.existsSync(image)) err(`${r}: нет assets/og/${slug}.png`);
    else {const b=fs.readFileSync(image);if(b.length<24||b.toString('hex',0,8)!=='89504e470d0a1a0a'||b.readUInt32BE(16)!==1200||b.readUInt32BE(20)!==630)err(`${r}: обложка должна быть PNG 1200×630`);}
  }
}
const today=new Date().toISOString().slice(0,10), sm=fs.readFileSync(path.join(ROOT,'sitemap.xml'),'utf8');
const locs=[...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
if(locs.length!==new Set(locs).size) err('sitemap.xml: дубли адресов');
const want=new Set(pages.map(pageUrl));
for(const u of [...want].filter(x=>!locs.includes(x))) err(`sitemap.xml: нет ${u}`);
for(const u of locs.filter(x=>!want.has(x))) err(`sitemap.xml: лишний адрес ${u}`);
for(const m of sm.matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod>/g)) if(!/^\d{4}-\d{2}-\d{2}$/.test(m[2])||m[2]>today)err(`sitemap.xml: lastmod ${m[2]} у ${m[1]}`);
const blog=fs.readFileSync(path.join(ROOT,'blog/index.html'),'utf8');
const cards=[...blog.matchAll(/<a class="post" href="\/blog\/([^/\"]+)\/" data-tags="([^\"]*)"><span class="rub">([^<]*)<\/span>/g)].map(m=>({slug:m[1],tags:m[2],rub:m[3]}));
for(const c of cards){
  const tags=c.tags.split(/\s+/).filter(Boolean);
  if(!tags.length||tags.length>2||tags.some(x=>!LABELS[x]))err(`blog/index.html: data-tags «${c.tags}» у ${c.slug}`);
  if(tags.length&&LABELS[tags[0]]!==c.rub)err(`blog/index.html: плашка у ${c.slug} не соответствует ${tags[0]}`);
  if(artDates.has(c.slug)){const page=fs.readFileSync(path.join(ROOT,'blog',c.slug,'index.html'),'utf8'),rub=page.match(/<div class="meta"><span>([^<]*)<\/span>/)?.[1];if(rub&&rub!==c.rub)err(`blog/${c.slug}: рубрика статьи ≠ карточке`);}
}
const seen=cards.map(c=>c.slug);
for(const slug of artDates.keys())if(!seen.includes(slug))err(`blog/index.html: нет карточки статьи ${slug}`);
const dates=seen.filter(s=>artDates.has(s)).map(s=>artDates.get(s));
if(JSON.stringify(dates)!==JSON.stringify([...dates].sort((a,b)=>b.localeCompare(a))))err('blog/index.html: карточки не по убыванию даты');
const home=fs.readFileSync(path.join(ROOT,'index.html'),'utf8'), homeSlugs=[...home.matchAll(/<a class="lpost" href="\/blog\/([^/\"]+)\/"/g)].map(m=>m[1]);
const newest=[...artDates].sort((a,b)=>b[1].localeCompare(a[1])).slice(0,3).map(x=>x[0]);
if(homeSlugs.length!==3)err(`index.html: в «Свежих статьях» ${homeSlugs.length} карточек вместо 3`);
else if([...homeSlugs].sort().join('|')!==[...newest].sort().join('|'))err(`index.html: «Свежие статьи» не соответствуют трём новым статьям`);
const { shouldSkip }=require('./build_dist.js');
for(const p of ['CLAUDE.md','content-plan.csv','factcheck','scripts','.claude','.github','.gitignore','package.json','package-lock.json'])if(fs.existsSync(path.join(ROOT,p))&&!shouldSkip(p))err(`build_dist: служебное «${p}» попадёт на сайт`);
const keys=fs.readdirSync(ROOT).filter(n=>/^[0-9a-f]{32}\.txt$/.test(n));
if(keys.length!==1)err(`ключ IndexNow: ожидался один <32 hex>.txt, найдено ${keys.length}`);
else if(fs.readFileSync(path.join(ROOT,keys[0]),'utf8').trim()!==keys[0].slice(0,-4))err('ключ IndexNow: имя файла и содержимое не совпадают');

async function render(){
  let chromium;try{({chromium}=require('playwright'));}catch{err('для --render установите Playwright: npm install --no-save playwright; npx playwright install chromium');return;}
  const only=process.argv.slice(2).filter(x=>x.startsWith('/'));
  const server=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';const file=path.resolve(ROOT,`.${p}`);if(!file.startsWith(ROOT+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.css')?'text/css; charset=utf-8':'application/octet-stream');createReadStream(file).pipe(res);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
  try{browser=await chromium.launch({headless:true});for(const vp of [{width:1440,height:900},{width:390,height:844}]){const page=await browser.newPage({viewport:vp}),js=[];page.on('pageerror',e=>js.push(String(e)));for(const f of pages){const u=pageUrl(f).slice(SITE.length);if(only.length&&!only.includes(u))continue;try{const response=await page.goto(`http://127.0.0.1:${server.address().port}${u}`,{waitUntil:'load'});await page.waitForTimeout(80);const width=await page.evaluate(()=>document.documentElement.scrollWidth);if(response.status()!==200)err(`${u}: ответ ${response.status()}`);if(width>vp.width)err(`${u}: горизонтальная прокрутка при ${vp.width}px (ширина ${width})`);}catch(e){err(`${u}: ошибка рендера ${e.message}`);}}for(const e of new Set(js))err(`ошибка JS при ${vp.width}px: ${e}`);await page.close();}
    // UX-regression suites are for full PR CI; targeted article/queue renders remain focused on requested URLs.
    if(!only.length){
    const local=`http://127.0.0.1:${server.address().port}`;
    const sample=['/','/otrasli/iot/','/blog/ezhegodnyj-otchet-gisp/'];
    // Native anchor and focus work even if scripts are disabled.
    for(const width of [320,1440]){
      const page=await browser.newPage({viewport:{width,height:844},javaScriptEnabled:false});
      for(const u of sample){
        await page.goto(local+u,{waitUntil:'load'});
        await page.keyboard.press('Tab');
        const focused=await page.evaluate(()=>({id:document.activeElement.className,top:document.activeElement.getBoundingClientRect().top}));
        if(focused.id!=='skip-link'||focused.top<0)err(`${u}: skip-link не первый/не виден при ${width}px без JS`);
        await page.keyboard.press('Enter');
        const target=await page.evaluate(()=>({id:document.activeElement.id,hash:location.hash}));
        if(target.id!=='main-content'||target.hash!=='#main-content')err(`${u}: skip-link не переводит фокус в main при ${width}px без JS`);
      }
      await page.close();
    }
    // Compact navigation: focus first link; Escape returns to trigger; Tab away closes it.
    for(const width of [320,390]){
      const page=await browser.newPage({viewport:{width,height:844}});
      for(const u of sample){
        await page.goto(local+u,{waitUntil:'load'});
        const btn=page.locator('.menu-btn');
        await btn.focus();
        await page.keyboard.press('Space');
        if(await btn.getAttribute('aria-expanded')!=='true'||!await page.evaluate(()=>document.activeElement===document.querySelector('.mnav a[href]')))err(`${u}: фокус не в открытом меню при ${width}px`);
        await page.keyboard.press('Escape');
        if(await btn.getAttribute('aria-expanded')!=='false'||!await page.evaluate(()=>document.activeElement===document.querySelector('.menu-btn')))err(`${u}: Escape не возвращает фокус при ${width}px`);
        await page.keyboard.press('Space');
        await page.keyboard.press('Shift+Tab');
        if(await btn.getAttribute('aria-expanded')!=='false')err(`${u}: уход фокуса не закрывает меню при ${width}px`);
      }
      await page.close();
    }
    // Estimate type is an editable, fixed context; no automatic transfer or real POST.
    const entries=[
      ['/otrasli/iot/','iot','IoT-устройство'],
      ['/otrasli/laboratornoe-oborudovanie/','lab','Лабораторное оборудование'],
      ['/otrasli/energetika-kipia/','controller','Контроллер'],
      ['/pribory/kontrollery/','controller','Контроллер']
    ];
    for(const width of [390,1440]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const posts=[];
      await page.route('**/*',route=>{if(route.request().method()==='POST'){posts.push(route.request().url());return route.abort();}return route.continue();});
      for(const [u,code,label] of entries){
        await page.goto(local+u,{waitUntil:'load'});
        const decline=page.getByRole('button',{name:'Отклонить',exact:true});
        if(await decline.isVisible())await decline.click();
        const target='/stoimost/?device='+code+'#estimate';
        const link=page.locator('main a[href="'+target+'"]').first();
        if(!await link.count()){err(`${u}: нет перехода к оценке ${code}`);continue;}
        await link.click();
        await page.waitForURL(local+target);
        await page.locator('#estimate').waitFor({state:'visible'});
        const selected=await page.locator('#estimate-form [name="device"]').inputValue();
        const summary=await page.locator('#estimate-form output').innerText();
        if(selected!==label||!summary.startsWith(label+' · '))err(`${u}: не выбран тип ${code} при ${width}px`);
        if(await page.locator('#estimate-attachment').isVisible()||await page.locator('#contact [name="task"]').inputValue())err(`${u}: расчёт перенесён без явного действия`);
        const manual=label==='Контроллер'?'IoT-устройство':'Контроллер';
        await page.locator('#estimate-form [name="device"]').selectOption({label:manual});
        if(!(await page.locator('#estimate-form output').innerText()).startsWith(manual+' · '))err(`${u}: тип нельзя изменить вручную`);
        // One local transfer/removal test at each width. The actual lead form is never submitted.
        if(code==='iot'){
          await page.locator('#contact [name="task"]').fill('Локальная тестовая заметка');
          await page.locator('#estimate-form button[type="submit"]').click();
          if(!await page.locator('#estimate-attachment').isVisible()||await page.locator('#contact [name="task"]').inputValue()!=='Локальная тестовая заметка')err(`${u}: ручной перенос не сохранил текст`);
          const attachment=page.locator('#estimate-attachment'), status=attachment.locator('[data-estimate-status]'), update=attachment.locator('[data-estimate-update]');
          const dataTask=()=>page.evaluate(()=>new FormData(document.querySelector('#contact form[data-lead]')).get('task'));
          const hours=page.locator('#estimate-form [name="hours"]'), rate=page.locator('#estimate-form [name="rate"]');
          const initial=await attachment.locator('[data-estimate-text]').innerText();
          if(await update.isVisible()||await status.textContent()||!(await dataTask()).includes(initial))err(`${u}: начальный снимок имеет ложное предупреждение или не приложен`);
          await hours.fill('120'); await rate.fill('1000');
          if(!await update.isVisible()||!(await status.textContent()).includes('предыдущий расчёт')||await attachment.locator('[data-estimate-text]').innerText()!==initial||!(await dataTask()).includes(initial))err(`${u}: изменение расчёта незаметно или автоматически заменяет снимок`);
          // An invalid input cannot update the attachment, and revalidating enables a deliberate update.
          await hours.fill('-1');
          await update.click();
          if(await attachment.locator('[data-estimate-text]').innerText()!==initial||!await update.isVisible())err(`${u}: недопустимое значение перезаписало расчёт`);
          await hours.fill('160');
          await update.click();
          const updated=await attachment.locator('[data-estimate-text]').innerText();
          const payload=await dataTask();
          if(updated===initial||!updated.includes('160 ч')||await update.isVisible()||await status.textContent()||!payload.startsWith('Локальная тестовая заметка')||!payload.includes(updated)||(payload.match(/Расчёт пользователя/g)||[]).length!==1)err(`${u}: явное обновление снимка или ручной текст заявки неверны`);
          await hours.fill('170'); await hours.fill('160');
          if(await update.isVisible()||await status.textContent())err(`${u}: возвращение к приложенным параметрам не очистило предупреждение`);
          await attachment.locator('[data-estimate-remove]').click();
          if(await attachment.isVisible()||await dataTask()!=='Локальная тестовая заметка')err(`${u}: не удаляется приложенный расчёт`);
        }
      }
      for(const suffix of ['', '#estimate','?device=bad#estimate','?device=iot&device=lab#estimate','?device=constructor#estimate','?device=iot']){
        await page.goto(local+'/stoimost/'+suffix,{waitUntil:'load'});
        await page.locator('#estimate').waitFor({state:'visible'});
        if(await page.locator('#estimate-form [name="device"]').inputValue()!=='Измерительный прибор')err(`неверный default для ${suffix||'plain'} при ${width}px`);
        if(await page.locator('#estimate-attachment').isVisible())err(`неожиданное приложение расчёта ${suffix}`);
      }
      if(posts.length)err(`переход/локальная редакция калькулятора вызвали ${posts.length} POST при ${width}px`);
      await page.close();
    }
    // All three sector briefs and the material page serve an editable, identical file on mobile/desktop.
    const brief='assets/materialy/brief-dannye.txt';
    for(const width of [390,1440]){
      const page=await browser.newPage({viewport:{width,height:844},acceptDownloads:true});
      for(const u of ['/otrasli/iot/','/otrasli/energetika-kipia/','/otrasli/agro-ekologiya/','/materialy/#brief-dannye']){
        await page.goto(local+u,{waitUntil:'load'});
        const decline=page.getByRole('button',{name:'Отклонить',exact:true});
        if(await decline.isVisible())await decline.click();
        const link=page.locator('main a[download][href="/'+brief+'"]');
        if(await link.count()!==1){err(`${u}: нет прямого скачивания брифа`);continue;}
        const promise=page.waitForEvent('download');
        await link.click();
        const download=await promise;
        const file=await download.path();
        if(download.suggestedFilename()!=='brief-dannye.txt'||!file||!fs.readFileSync(file).equals(fs.readFileSync(path.join(ROOT,brief))))err(`${u}: бриф скачивается неверно при ${width}px`);
      }
      await page.close();
    }
    // Topic-specific links from articles with commercial intent.
    const metro=[
      ['/blog/metodika-poverki-razrabotka/','/marshrut/?request=verification-method#contact','Нужно обсудить разработку методики поверки и требования к прибору.',2],
      ['/blog/mezhpoverochnyj-interval-si/','/marshrut/?request=verification-interval#contact','Нужно обсудить обоснование межповерочного интервала для разрабатываемого прибора.',2],
      ['/blog/poverka-kalibrovka-raznica/','/uslugi/razrabotka-pribora/?request=measurement-device#contact','Нужно обсудить разработку измерительного прибора и требования к точности.',2]
    ];
    for(const width of [390,1440]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const posts=[];
      await page.route('**/*',route=>{if(route.request().method()==='POST'){posts.push(route.request().url());return route.abort();}return route.continue();});
      for(const [u,href,topic,count] of metro){
        await page.goto(local+u,{waitUntil:'load'});
        const decline=page.getByRole('button',{name:'Отклонить',exact:true});
        if(await decline.isVisible())await decline.click();
        const links=page.locator('a[href="'+href+'"]');
        if(await links.count()!==count){err(`${u}: количество тематических переходов изменено`);continue;}
        // Click the in-content CTA at both mobile and desktop widths.
        if(!await links.first().isVisible()){err(`${u}: тематический переход не виден при ${width}px`);continue;}
        await links.first().click();
        await page.waitForURL(local+href);
        const task=page.locator('#contact [name="task"]');
        if(await task.inputValue()!==topic||!(await task.getAttribute('aria-describedby')||'').includes('inquiry-context-hint'))err(`${u}: не заполнена безопасная тема при ${width}px`);
        await task.fill('Локально отредактированная тема');
        if(await task.inputValue()!=='Локально отредактированная тема')err(`${u}: поле темы не редактируется`);
      }
      if(posts.length)err(`тематические переходы вызвали ${posts.length} POST при ${width}px`);
      await page.close();
    }
    // After the preliminary route, reach the existing inquiry by one explicit link; no automatic submission.
    for(const width of [390,1440]){
      const page=await browser.newPage({viewport:{width,height:844},acceptDownloads:true});
      const posts=[];
      await page.route('**/*',route=>{if(route.request().method()==='POST'){posts.push(route.request().url());return route.abort();}return route.continue();});
      await page.goto(local+'/marshrut/',{waitUntil:'load'});
      const decline=page.getByRole('button',{name:'Отклонить',exact:true});
      if(await decline.isVisible())await decline.click();
      if(await page.locator('#route-download').isVisible())err('незавершённый маршрут предлагает скачать результат');
      for(const [name,val] of [['med','no'],['pwr','lv'],['si','no'],['rohs','unk'],['vol','ser']])await page.locator('#route-cfg input[name="'+name+'"][value="'+val+'"]').check();
      if(!(await page.locator('#route-res h3').count()))err(`маршрут не показан при ${width}px`);

      const resultFile=async()=>{
        const promise=page.waitForEvent('download');
        await page.locator('#route-download').click();
        const download=await promise, file=await download.path();
        if(download.suggestedFilename()!=='route-gmt.txt'||!file){err('файл маршрута не скачивается при '+width+'px');return ''}
        return fs.readFileSync(file,'utf8');
      };
      let text=await resultFile();
      if(!text.includes('Низкое напряжение: 12/24 В')||!text.includes('Серийно')||!text.includes('Техрегламенты ЕАЭС')||!text.includes('не юридическое заключение')||!await page.locator('#route-download-status').isVisible())err('скачанный маршрут не включает ответы и оговорку при '+width+'px');
      await page.locator('#route-cfg input[name="med"][value="yes"]').check();
      text=await resultFile();
      if(!text.includes('Да, медицинское')||!text.includes('Маршрут: регистрация медицинского изделия')||text.includes('Техрегламенты ЕАЭС'))err('скачанный маршрут не обновлён после изменения при '+width+'px');
      await page.locator('#route-cfg input[name="med"][value="no"]').check();
      if(await page.locator('#contact [name="task"]').inputValue()||await page.locator('#contact [name="consent_pd"]').isChecked())err('скачивание изменило заявку');
      await page.locator('#route-next a[href="#contact"]').click();
      await page.waitForURL(local+'/marshrut/#contact');
      await page.waitForFunction(()=>{const r=document.querySelector('#contact').getBoundingClientRect();return r.top>=-1&&r.top<window.innerHeight;});
      if(await page.locator('#contact [name="task"]').inputValue())err(`маршрут изменил поле заявки при ${width}px без согласованной темы`);
      const promise=page.waitForEvent('download');
      await page.locator('#route-next a[download]').click();
      const download=await promise;
      const file=await download.path();
      if(download.suggestedFilename()!=='sert.txt'||!file||!fs.readFileSync(file).equals(fs.readFileSync(path.join(ROOT,'assets/materialy/sert.txt'))))err(`чек-лист маршрута не скачивается при ${width}px`);
      if(posts.length)err(`расчёт маршрута вызвал ${posts.length} POST при ${width}px`);
      await page.close();
    }
    // A visitor can enter the modernization brief from either related service and reach the existing form.
    for(const width of [390,1440]){
      const page=await browser.newPage({viewport:{width,height:844}});
      for(const u of ['/uslugi/skhemotekhnika/','/uslugi/proshivki/']){
        await page.goto(local+u,{waitUntil:'load'});
        const decline=page.getByRole('button',{name:'Отклонить',exact:true});
        if(await decline.isVisible())await decline.click();
        await page.locator('main a[href="/uslugi/dorabotka-pribora/#project-intake"]').click();
        await page.waitForURL(local+'/uslugi/dorabotka-pribora/#project-intake');
        await page.locator('#project-intake a[href="#contact"]').click();
        await page.waitForURL(local+'/uslugi/dorabotka-pribora/#contact');
        if(!await page.locator('#contact form[data-lead]').isVisible())err(`бриф доработки не ведёт к форме при ${width}px`);
      }
      await page.close();
    }
    // Related services point to the real project intake, with optional checklist and existing request form.
    for(const width of [320,1440]){
      const page=await browser.newPage({viewport:{width,height:844},acceptDownloads:true});
      const posts=[];
      await page.route('**/*',route=>{if(route.request().method()==='POST'){posts.push(route.request().url());return route.abort();}return route.continue();});
      for(const [source,target] of [['/uslugi/proshivki/','/uslugi/prikladnoe-po/'],['/uslugi/skhemotekhnika/','/uslugi/korpusa-prototipy/']]){
        await page.goto(local+source,{waitUntil:'load'});
        const decline=page.getByRole('button',{name:'Отклонить',exact:true});
        if(await decline.isVisible())await decline.click();
        await page.locator('main a[href="'+target+'#project-intake"]').click();
        await page.waitForURL(local+target+'#project-intake');
        if(await page.locator('#project-intake tbody tr').count()!==4||!await page.locator('#project-intake h2').isVisible())err(`${source}: входной бриф услуг не показан при ${width}px`);
        await page.waitForFunction(()=>{const r=document.querySelector('#project-intake').getBoundingClientRect();return r.top>=-1&&r.top<window.innerHeight;});
        const downloadable=page.waitForEvent('download');
        await page.locator('#project-intake a[download]').click();
        const download=await downloadable;
        const save=await download.path();
        if(download.suggestedFilename()!=='tz.txt'||!save||!fs.readFileSync(save).equals(fs.readFileSync(path.join(ROOT,'assets/materialy/tz.txt'))))err(`${target}: шаблон не скачивается при ${width}px`);
        await page.locator('#project-intake a[href="#contact"]').click();
        await page.waitForURL(local+target+'#contact');
        if(!await page.locator('#contact form[data-lead]').isVisible()||await page.locator('#contact [name="task"]').inputValue()||await page.locator('#contact [name="consent_pd"]').isChecked())err(`${target}: переход не сохранил обычную форму при ${width}px`);
      }
      if(posts.length)err(`переходы брифов вызвали ${posts.length} POST при ${width}px`);
      await page.close();
    }
    // Expanded blog results precede the button in DOM order. Keyboard users must land on them.
    for(const width of [320,1440]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const posts=[];
      await page.route('**/*',route=>{if(route.request().method()==='POST'){posts.push(route.request().url());return route.abort();}return route.continue();});
      await page.goto(local+'/blog/',{waitUntil:'load'});
      const decline=page.getByRole('button',{name:'Отклонить',exact:true});
      if(await decline.isVisible())await decline.click();
      const cards=page.locator('#posts .post'), total=await cards.count();
      const button=page.locator('#blog-more button');
      const query=page.locator('#query');
      const visible=page.locator('#posts .post:not([hidden])');
      const focusedIndex=()=>page.evaluate(()=>Array.from(document.querySelectorAll('#posts .post')).indexOf(document.activeElement));
      if(total<=5||await visible.count()!==5)err(`блог: исходная выдача неверна при ${width}px`);
      await button.press('Enter');
      if(await visible.count()!==total||await focusedIndex()!==5||await button.getAttribute('aria-expanded')!=='true')err(`блог: при раскрытии не сфокусирована первая новая статья при ${width}px`);
      await page.waitForFunction(()=>{const r=document.activeElement.getBoundingClientRect();return r.top>=0&&r.top<window.innerHeight;});
      await page.keyboard.press('Tab');
      if(await focusedIndex()!==6)err(`блог: Tab пропускает раскрытые статьи при ${width}px`);
      await button.press('Enter');
      if(await visible.count()!==5||await focusedIndex()!==0||await button.getAttribute('aria-expanded')!=='false')err(`блог: сворачивание не возвращает к первой статье при ${width}px`);
      await query.fill('zzzzzz-not-an-existing-article');
      if(await page.locator('#posts').isVisible()||!await page.locator('#empty').isVisible()||await page.locator('#found').textContent()!=='Найдено 0')err(`блог: пустая выдача не показывает альтернативные направления при ${width}px`);
      if(await page.evaluate(()=>document.documentElement.scrollWidth)>width)err(`блог: пустая выдача вызывает горизонтальную прокрутку при ${width}px`);
      await page.locator('#reset-search').click();
      if(!await page.locator('#posts').isVisible()||await page.locator('#empty').isVisible()||await visible.count()!==5||!await page.evaluate(()=>document.activeElement===document.getElementById('query')))err(`блог: сброс поиска не вернул статьи и фокус при ${width}px`);
      await query.fill('zzzzzz-not-an-existing-article');
      await page.locator('#empty a[href="/pribory/datchiki/"]').click();
      await page.waitForURL(local+'/pribory/datchiki/');
      if(!await page.locator('a[href="#contact"]').first().isVisible())err(`блог: переход от пустой выдачи не ведёт к существующему направлению при ${width}px`);
      if(posts.length)err(`блог: навигация вызвала ${posts.length} POST при ${width}px`);
      await page.close();
    }
    // Test the recovery navigation directly; Timeweb's HTTP404 status is checked against a real missing URL after deployment.
    for(const width of [320,1440]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const actions=['/','/#services','/blog/','/stoimost/#estimate','/kontakty/#contact'];
      for(const action of actions){
        await page.goto(local+'/404.html',{waitUntil:'load'});
        const decline=page.getByRole('button',{name:'Отклонить',exact:true});
        if(await decline.isVisible())await decline.click();
        if(await page.locator('h1').textContent()!=='Страница не найдена'||await page.locator('meta[name="robots"]').getAttribute('content')!=='noindex'||await page.evaluate(()=>document.documentElement.scrollWidth)>width)err(`404: заголовок, noindex или мобильная вёрстка неверны при ${width}px`);
        const link=page.locator('main nav a[href="'+action+'"]');
        await link.press('Enter');
        await page.waitForURL(local+action);
        if(!await page.locator('h1').isVisible())err(`404: переход к ${action} не отобразил страницу при ${width}px`);
        if(action.includes('#')){
          const id=action.split('#')[1];await page.locator('#'+id).waitFor({state:'visible'});
        }
      }
      await page.close();
    }
    // Compatibility brief is available from relevant services without assuming interchangeability.
    for(const width of [390,1440]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const posts=[];
      await page.route('**/*',route=>{if(route.request().method()==='POST'){posts.push(route.request().url());return route.abort();}return route.continue();});
      for(const source of ['/pribory/datchiki/','/uslugi/dorabotka-pribora/']){
        await page.goto(local+source,{waitUntil:'load'});
        const decline=page.getByRole('button',{name:'Отклонить',exact:true});
        if(await decline.isVisible())await decline.click();
        await page.locator('main a[href="/otrasli/promyshlennost/#compatibility-brief"]').click();
        await page.waitForURL(local+'/otrasli/promyshlennost/#compatibility-brief');
        const brief=page.locator('#compatibility-brief');
        if(await brief.locator('tbody tr').count()!==4||!await brief.locator('h2').isVisible())err(`${source}: бриф замены не показан при ${width}px`);
        await page.waitForFunction(()=>{const r=document.querySelector('#compatibility-brief').getBoundingClientRect();return r.top>=-1&&r.top<window.innerHeight;});
        const faqOk=await page.evaluate(()=>{
          const details=Array.from(document.querySelectorAll('.faq details')).find(x=>x.querySelector('summary').textContent==='Можно заменить импортное устройство своим?');
          const graph=JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
          const entry=graph.find(x=>x['@type']==='FAQPage').mainEntity.find(x=>x.name===details.querySelector('summary').textContent);
          return details.querySelector('p').textContent===entry.acceptedAnswer.text&&entry.acceptedAnswer.text.includes('Допустимость установки без изменений зависит');
        });
        if(!faqOk)err(`промышленность: FAQ о замене не соответствует JSON-LD при ${width}px`);
        await brief.locator('a[href="#contact"]').click();
        await page.waitForURL(local+'/otrasli/promyshlennost/#contact');
        if(!await page.locator('#contact form[data-lead]').isVisible()||await page.locator('#contact [name="task"]').inputValue()||await page.locator('#contact [name="consent_pd"]').isChecked())err(`промышленность: форма недоступна или заполнена без действия при ${width}px`);
      }
      if(posts.length)err(`бриф замены вызвал ${posts.length} POST при ${width}px`);
      await page.close();
    }

    // Expert-guide CTAs go directly to the relevant existing service and editable lead form.
    for(const width of [390,1440]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const posts=[];
      await page.route('**/*',route=>{if(route.request().method()==='POST'){posts.push(route.request().url());return route.abort();}return route.continue();});
      const cases=[
  [
    "/blog/faq-po-razrabotke-proshivok/",
    "/uslugi/proshivki/?request=firmware#contact",
    "Нужно оценить разработку или доработку прошивки прибора."
  ],
  [
    "/blog/faq-po-razrabotke-po-k-priboram/",
    "/uslugi/prikladnoe-po/#contact",
    ""
  ],
  [
    "/blog/razrabotka-pribora-pod-klyuch/",
    "/uslugi/razrabotka-pribora/?request=new-device#contact",
    "Нужно оценить разработку нового прибора под ключ."
  ],
  [
    "/blog/faq-po-razrabotke-priborov/",
    "/uslugi/razrabotka-pribora/#contact",
    ""
  ]
];
      for(const [source,href,topic] of cases){
        for(let pos=0;pos<2;pos++){
          await page.goto(local+source,{waitUntil:'load'});
          const decline=page.getByRole('button',{name:'Отклонить',exact:true});
          if(await decline.isVisible())await decline.click();
          const links=page.locator('main a.btn.btn-cta[href="'+href+'"]');
          if(await links.count()!==2)err(source+': expected two contextual links at '+width+'px');
          await links.nth(pos).click();
          await page.waitForURL(local+href);
          const form=page.locator('#contact form[data-lead]');
          const task=form.locator('[name="task"]');
          if(!await form.isVisible()||await task.inputValue()!==topic||await form.locator('[name="consent_pd"]').isChecked())err(source+': form context or consent incorrect at '+width+'px');
          await task.fill('Тест редактирования без отправки');
          if(await task.inputValue()!=='Тест редактирования без отправки')err(source+': task not editable');
        }
      }
      if(posts.length)err('contextual CTA sent '+posts.length+' POST at '+width+'px');
      await page.close();
    }

    // Download materials remain available and next-step routes point to the existing service/brief.
    for(const width of [320,1440]){
      const page=await browser.newPage({viewport:{width,height:844},acceptDownloads:true});
      const posts=[];
      await page.route('**/*',route=>{if(route.request().method()==='POST'){posts.push(route.request().url());return route.abort();}return route.continue();});
      const source='/materialy/';
      await page.goto(local+source,{waitUntil:'load'});
      const decline=page.getByRole('button',{name:'Отклонить',exact:true});
      if(await decline.isVisible())await decline.click();
      for(const name of ['tz.txt','sert.txt','seriya.txt','firmware.txt']){
        const asset='/assets/materialy/'+name;
        const [download]=await Promise.all([page.waitForEvent('download'),page.locator('main a[download][href="'+asset+'"]').click()]);
        if(download.suggestedFilename()!==name||!fs.readFileSync(await download.path()).equals(fs.readFileSync(path.join(ROOT,asset))))err('materialy: download mismatch '+asset+' at '+width+'px');
      }
      for(const [href,target] of [
        ['/uslugi/razrabotka-pribora/#project-brief','#project-brief'],
        ['/uslugi/proshivki/?request=firmware#contact','#contact form[data-lead]'],
        ['/uslugi/dorabotka-pribora/#project-intake','#project-intake'],
        ['/marshrut/','main'],
        ['#obrazec-si','#obrazec-si'],
        ['#brief-dannye','#brief-dannye']
      ]){
        await page.goto(local+source,{waitUntil:'load'});
        await page.locator('#next-steps a[href="'+href+'"]').click();
        await page.waitForURL(local+(href.startsWith('#')?source+href:href));
        if(!await page.locator(target).isVisible())err('materialy: target absent '+href+' at '+width+'px');
        if(href.includes('request=firmware')){
          const form=page.locator('#contact form[data-lead]');
          if(await form.locator('[name="task"]').inputValue()!=='Нужно оценить разработку или доработку прошивки прибора.'||await form.locator('[name="consent_pd"]').isChecked())err('materialy: firmware route context wrong at '+width+'px');
        }
      }
      if(posts.length)err('materialy: '+posts.length+' unintended POST at '+width+'px');
      await page.close();
    }

    // Updated personal-data explanations in two FAQs must match their visible answers and source links.
    for(const width of [390,1440]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const refs=[
        ['/blog/faq-po-razrabotke-po-k-priboram/','Где хранить данные, если ПО обрабатывает персональные данные?'],
        ['/uslugi/prikladnoe-po/','Как вы защищаете данные, которые собирает прибор?']
      ];
      for(const [route,question] of refs){
        await page.goto(local+route,{waitUntil:'load'});
        const decline=page.getByRole('button',{name:'Отклонить',exact:true});
        if(await decline.isVisible())await decline.click();
        const summary=page.locator('summary').filter({hasText:question});
        if(await summary.count()!==1)err(route+': FAQ question missing at '+width+'px');
        await summary.click();
        const ok=await summary.evaluate((el,url)=>{
          const answer=el.parentElement.querySelector('p'), link=answer.querySelector('a');
          const graphs=[...document.querySelectorAll('script[type="application/ld+json"]')].flatMap(node=>{const g=JSON.parse(node.textContent);return g['@graph']||[g]});
          const q=graphs.find(g=>g['@type']==='FAQPage').mainEntity.find(q=>q.name===el.textContent);
          return answer.getBoundingClientRect().height>0&&answer.textContent===q.acceptedAnswer.text&&link?.getAttribute('href')===url&&answer.textContent.includes('ч. 5 ст. 18')&&answer.textContent.toLowerCase().includes('исключения');
        },"https://www8.minobrnauki.gov.ru/open_ministry/gossluzhba/entry/files/%D0%A4%D0%B5%D0%B4%D0%B5%D1%80%D0%B0%D0%BB%D1%8C%D0%BD%D1%8B%D0%B9%20%D0%B7%D0%B0%D0%BA%D0%BE%D0%BD%20%D0%BE%D1%82%2027.07.2006%20N%20152-%D0%A4%D0%97%20%28%D1%80%D0%B5%D0%B4.%20%D0%BE%D1%82%2024.06.2025.pdf#page=29");
        if(!ok)err(route+': revised source or FAQ schema mismatch at '+width+'px');
      }
      await page.goto(local+'/blog/soft-dlya-pribora/',{waitUntil:'load'});
      if(await page.locator('article a[href="'+"https://www8.minobrnauki.gov.ru/open_ministry/gossluzhba/entry/files/%D0%A4%D0%B5%D0%B4%D0%B5%D1%80%D0%B0%D0%BB%D1%8C%D0%BD%D1%8B%D0%B9%20%D0%B7%D0%B0%D0%BA%D0%BE%D0%BD%20%D0%BE%D1%82%2027.07.2006%20N%20152-%D0%A4%D0%97%20%28%D1%80%D0%B5%D0%B4.%20%D0%BE%D1%82%2024.06.2025.pdf#page=29"+'"]').count()!==1)err('soft-dlya-pribora: current article 18 source missing');
      await page.close();
    }

    // Certification guides lead to the existing route configurator or appropriate contact form.
    for(const width of [390,1440]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const posts=[];
      await page.route('**/*',route=>{if(route.request().method()==='POST'){posts.push(route.request().url());return route.abort();}return route.continue();});
      const cases=[
  [
    "/blog/sertifikaciya-ili-deklarirovanie/",
    [
      [
        "Описать прибор",
        "/marshrut/#contact"
      ],
      [
        "Определить маршрут",
        "/marshrut/#route-cfg"
      ]
    ]
  ],
  [
    "/blog/tehreglamenty-na-pribory/",
    [
      [
        "Описать прибор",
        "/marshrut/#contact"
      ],
      [
        "Составить карту",
        "/marshrut/#route-cfg"
      ]
    ]
  ],
  [
    "/blog/stoimost-i-sroki-sertifikacii/",
    [
      [
        "Описать прибор",
        "/marshrut/#contact"
      ],
      [
        "Оценить маршрут",
        "/marshrut/#route-cfg"
      ]
    ]
  ],
  [
    "/blog/faq-po-sertifikacii-priborov/",
    [
      [
        "Задать вопрос",
        "/marshrut/#contact"
      ],
      [
        "Задать вопрос эксперту",
        "/marshrut/#contact"
      ]
    ]
  ]
];
      for(const [source,links] of cases){
        for(const [label,href] of links){
          await page.goto(local+source,{waitUntil:'load'});
          const decline=page.getByRole('button',{name:'Отклонить',exact:true});
          if(await decline.isVisible())await decline.click();
          const button=page.locator('main a.btn.btn-cta[href="'+href+'"]').filter({hasText:new RegExp('^'+label+'$')});
          if(await button.count()!==1)err(source+': contextual certification link missing at '+width+'px');
          await button.click();await page.waitForURL(local+href);
          const form=page.locator('#contact form[data-lead]');
          if(!await form.isVisible()||await form.locator('[name="task"]').inputValue()||await form.locator('[name="consent_pd"]').isChecked())err(source+': lead context or consent incorrect at '+width+'px');
          if(href.endsWith('#route-cfg')&&!await page.locator('#route-cfg').isVisible())err(source+': configurator not visible at '+width+'px');
        }
      }
      if(posts.length)err('certification guides sent '+posts.length+' POST at '+width+'px');
      await page.close();
    }

    // A specific civilian lab software landing is discoverable via three contextual links and reuses the existing form.
    for(const width of [320,390,1440]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const posts=[];
      await page.route('**/*',route=>{if(route.request().method()==='POST'){posts.push(route.request().url());return route.abort();}return route.continue();});
      const landing='/uslugi/po-dlya-laboratornyh-priborov/',contact='/uslugi/prikladnoe-po/#contact';
      for(const source of ['/uslugi/prikladnoe-po/','/otrasli/laboratornoe-oborudovanie/','/blog/soft-dlya-pribora/']){
        await page.goto(local+source,{waitUntil:'load'});
        const decline=page.getByRole('button',{name:'Отклонить',exact:true});
        if(await decline.isVisible())await decline.click();
        const link=page.locator('main a[href="'+landing+'"]');
        if(await link.count()!==1)err(source+': discoverable link to lab software missing');
        await link.click();await page.waitForURL(local+landing);
        if(await page.locator('h1').textContent()!=='Разработка ПО для лабораторных приборов на заказ'||await page.locator('form').count()||await page.evaluate(()=>document.documentElement.scrollWidth)>width)err(landing+': rendering or form duplication at '+width+'px');
        await page.locator('main a.btn.btn-cta[href="'+contact+'"]').click();await page.waitForURL(local+contact);
        const form=page.locator('#contact form[data-lead]');
        if(!await form.isVisible()||await form.locator('[name="task"]').inputValue()||await form.locator('[name="consent_pd"]').isChecked())err(landing+': existing form unavailable or prefilled at '+width+'px');
      }
      await page.goto(local+landing,{waitUntil:'load'});
      await page.locator('.topbar a.btn.btn-cta[href="'+contact+'"]').click();await page.waitForURL(local+contact);
      if(!await page.locator('#contact form[data-lead]').isVisible()||posts.length)err(landing+': header CTA or unintended POST at '+width+'px');
      await page.close();
      const basic=await browser.newPage({viewport:{width,height:844},javaScriptEnabled:false});
      await basic.goto(local+landing,{waitUntil:'load'});
      await basic.locator('main a.btn.btn-cta[href="'+contact+'"]').click();await basic.waitForURL(local+contact);
      if(!await basic.locator('#contact form[data-lead]').isVisible())err(landing+': native link fails without JS at '+width+'px');
      await basic.close();
    }

    // Greenhouse-monitoring scope is discoverable on the existing civilian agriculture landing.
    for(const width of [320,390,1440]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const posts=[];
      await page.route('**/*',route=>{if(route.request().method()==='POST'){posts.push(route.request().url());return route.abort();}return route.continue();});
      const source='/otrasli/agro-ekologiya/';
      await page.goto(local+source,{waitUntil:'load'});
      const decline=page.getByRole('button',{name:'Отклонить',exact:true});
      if(await decline.isVisible())await decline.click();
      const box=page.locator('#greenhouse');
      if(await box.locator('h2').textContent()!=='Разработка системы мониторинга микроклимата теплицы'||await box.locator('tbody tr').count()!==3||await box.locator('a[href^="https://www.fao.org/"]').count()!==1||await page.evaluate(()=>document.documentElement.scrollWidth)>width)err(source+': greenhouse scope or responsive layout incorrect at '+width+'px');
      for(const question of ['Можно ли разработать мониторинг микроклимата теплицы без управления поливом?','Можно ли подключить установленные в теплице датчики?']){
        const summary=page.locator('summary').filter({hasText:question});
        if(await summary.count()!==1)err(source+': greenhouse FAQ missing');
        await summary.click();
        const ok=await summary.evaluate(el=>{
          const g=JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@graph'].find(x=>x['@type']==='FAQPage');
          const q=g.mainEntity.find(x=>x.name===el.textContent);
          const answer=el.parentElement.querySelector('p');
          return answer.getBoundingClientRect().height>0&&answer.textContent===q.acceptedAnswer.text;
        });
        if(!ok)err(source+': greenhouse FAQ schema or visible answer incorrect at '+width+'px');
      }
      await box.locator('a.btn.btn-cta[href="#contact"]').click();
      await page.waitForURL(local+source+'#contact');
      const form=page.locator('#contact form[data-lead]');
      if(!await form.isVisible()||await form.locator('[name="task"]').inputValue()||await form.locator('[name="consent_pd"]').isChecked())err(source+': existing form unavailable or unexpected context');
      await box.locator('a[href="/materialy/#brief-dannye"]').click();
      await page.waitForURL(local+'/materialy/#brief-dannye');
      if(!await page.locator('#brief-dannye').isVisible()||posts.length)err(source+': project brief or unintended POST at '+width+'px');
      await page.close();
    }

    // Glossary search indexes only existing terms; all definitions are present without JavaScript.
    for(const width of [320,1440]){
      const page=await browser.newPage({viewport:{width,height:844}});
      const requests=[];
      await page.goto(local+'/glossarij/',{waitUntil:'load'});
      const decline=page.getByRole('button',{name:'Отклонить',exact:true});
      if(await decline.isVisible())await decline.click();
      const query=page.locator('#gloss-query');
      const terms=page.locator('.gloss .term'), total=await terms.count();
      if(total<41||!await page.locator('#gloss-search').isVisible()||await page.locator('.gloss .term:not([hidden])').count()!==total)err('глоссарий: исходный список или поиск отсутствует');
      const url=page.url();
      page.on('request',r=>requests.push({url:r.url(),type:r.resourceType()}));
      for(const [q,id] of [['   ПОВЁРКА  ','poverka'],['BOM','bom'],['ГОСТ ИСО / МЭК 17025','gost-iso-iec-17025-2019'],['004/2011','nizkovoltnoe-oborudovanie'],['ТУ','tehnicheskie-usloviya']]){
        await query.fill(q);
        if(!await page.locator('#'+id+' dt').isVisible()||await page.locator('#gloss-count').textContent()==='Найдено 0 из '+total)err('глоссарий: запрос '+q+' не нашёл '+id+' при '+width+'px');
      }
      await query.fill('zzzz-no-such-term');
      if(!await page.locator('#gloss-empty').isVisible()||await page.locator('.gloss .term:not([hidden])').count()!==0||await page.locator('#gloss-count').textContent()!=='Найдено 0 из '+total)err('глоссарий: пустая выдача неверна');
      if(await page.evaluate(()=>document.documentElement.scrollWidth)>width)err('глоссарий: переполнение при '+width+'px');
      await page.locator('#gloss-reset').click();
      if(await query.inputValue()||await page.locator('.gloss .term:not([hidden])').count()!==total||await page.locator('#gloss-empty').isVisible()||!await query.evaluate(el=>el===document.activeElement))err('глоссарий: очистка не восстановила список/фокус');
      await query.fill('Gerber');await query.press('Escape');
      if(await query.inputValue()||await page.locator('.gloss .term:not([hidden])').count()!==total)err('глоссарий: Escape не очистил поиск');
      if(page.url()!==url||requests.some(r=>r.url.includes('zzzz-no-such-term')||['document','fetch','xhr'].includes(r.type)))err('глоссарий: локальный поиск вызвал запрос/изменил URL');
      await query.fill('Gerber');
      await page.locator('.gnav a[href="#metrologiya"]').click();
      await page.waitForURL(local+'/glossarij/#metrologiya');
      if(!await page.locator('#metrologiya h2').isVisible()||await query.inputValue())err('глоссарий: переход по рубрике не очистил фильтр');
      await page.goto(local+'/glossarij/#bom',{waitUntil:'load'});
      if(!await page.locator('#bom dt').isVisible())err('глоссарий: вход по якорю не показывает термин');
      await page.close();
      const nojs=await browser.newPage({viewport:{width,height:844},javaScriptEnabled:false});
      await nojs.goto(local+'/glossarij/#gerber',{waitUntil:'load'});
      if(await nojs.locator('#gloss-search').isVisible()||await nojs.locator('.gloss .term:visible').count()!==total||!await nojs.locator('#gerber dt').isVisible())err('глоссарий: список/якорь недоступен без JS');
      await nojs.close();
    }
    // Glossary anchors from the commercial page and the BOM article.
    for(const width of [390,1440]){
      const page=await browser.newPage({viewport:{width,height:844}});
      for(const [u,anchor] of [['/uslugi/skhemotekhnika/','gerber'],['/blog/zamena-ekb-lokalizaciya/','bom'],['/uslugi/dorabotka-pribora/','reviziya-platy']]){
        await page.goto(local+u,{waitUntil:'load'});
        const decline=page.getByRole('button',{name:'Отклонить',exact:true});
        if(await decline.isVisible())await decline.click();
        await page.locator('a[href="/glossarij/#'+anchor+'"]').first().click();
        await page.waitForURL(local+'/glossarij/#'+anchor);
        if(!await page.locator('#'+anchor+' dt').isVisible())err(`${u}: определение ${anchor} не видно при ${width}px`);
        await page.waitForFunction(id=>{const r=document.getElementById(id).getBoundingClientRect();return r.top>=-1&&r.top<window.innerHeight;},anchor);
      }
      await page.close();
    }
    }
  }catch(e){err(`render: ${e.message}`);}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
}
(async()=>{if(process.argv.includes('--render'))await render();for(const e of errors)console.error('ОШИБКА:',e);console.log(`check_blog: страниц ${pages.length}, статей ${articles.length}, ошибок ${errors.length}`);process.exitCode=errors.length?1:0;})();
