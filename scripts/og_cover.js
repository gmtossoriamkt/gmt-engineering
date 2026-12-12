#!/usr/bin/env node
// Создаёт PNG-обложки 1200×630 в фирменном стиле. Нужен пакет playwright и установленный Chromium.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createReadStream } = require('node:fs');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml','.js':'text/javascript' };
const TPL = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/assets/fonts.css"><style>
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;background:#102B3F;font-family:Montserrat,sans-serif;color:#fff;position:relative;overflow:hidden}
.dots{position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.07) 1.2px,transparent 1.2px);background-size:24px 24px}
.wrap{position:absolute;left:80px;top:70px;right:330px;bottom:60px;display:flex;flex-direction:column}
.logo{display:flex;align-items:center;gap:18px;font-weight:800;font-size:36px;letter-spacing:.5px}.logo i{width:3px;height:38px;background:#00B3B3;display:block}.logo span{font-weight:600;font-size:17px;letter-spacing:6px}
.rub{margin-top:46px;align-self:flex-start;border:2px solid #00B3B3;color:#5fd6d6;border-radius:999px;padding:8px 18px;font-weight:600;font-size:19px}
h1{margin-top:22px;font-weight:700;line-height:1.12;letter-spacing:-.5px}.foot{margin-top:auto;display:flex;align-items:center;gap:18px;font-weight:600;font-size:22px;color:#cfe3ee}.foot b{width:46px;height:3px;background:#00B3B3;display:block}
svg{position:absolute;right:40px;top:115px}
</style></head><body><div class="dots"></div><svg width="260" height="400" viewBox="0 0 260 400" fill="none" stroke="#5fc4c4" stroke-width="3"><rect x="70" y="130" width="150" height="150" rx="16" fill="#163954" stroke="#7fd1d1"/><rect x="108" y="168" width="74" height="74" rx="6" stroke="#00B3B3"/><path d="M100 130V60H60V20M145 130V40M190 130V80H240V30M70 170H20V120M70 215H10M70 255H30V300M100 280V350H60V380M145 280V370M190 280V330H240"/><g fill="#00B3B3" stroke="none"><circle cx="60" cy="20" r="7"/><circle cx="145" cy="40" r="7"/><circle cx="240" cy="30" r="7"/><circle cx="20" cy="120" r="7"/><circle cx="10" cy="215" r="7"/><circle cx="30" cy="300" r="7"/><circle cx="60" cy="380" r="7"/><circle cx="145" cy="370" r="7"/><circle cx="240" cy="330" r="7"/></g></svg><div class="wrap"><div class="logo">ГМТ<i></i><span>ИНЖИНИРИНГ</span></div><div class="rub">{{RUB}}</div><h1 id="h">{{TITLE}}</h1><div class="foot"><b></b>Блог · gmt-engineering.ru</div></div></body></html>`;
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const decode = s => s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|mdash|ndash);/gi,(_,x)=>x[0]==='#'?(x[1].toLowerCase()==='x'?String.fromCodePoint(parseInt(x.slice(2),16)):String.fromCodePoint(parseInt(x.slice(1),10))):({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:'\u00a0',mdash:'—',ndash:'–'})[x.toLowerCase()]||`&${x};`);
const argSlugs = process.argv.slice(2);
if (!argSlugs.length) { console.error('Использование: node scripts/og_cover.js <slug> [slug...]'); process.exit(1); }
function safeFile(url) {
  const pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname);
  const file = path.resolve(ROOT, `.${pathname}`);
  return file.startsWith(ROOT + path.sep) ? file : null;
}
const server = http.createServer((req,res)=>{
  const file = safeFile(req.url);
  if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  res.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream'); createReadStream(file).pipe(res);
});
(async()=>{
  let browser;
  try {
    const { chromium } = require('playwright');
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    browser = await chromium.launch({ headless:true });
    const page = await browser.newPage({ viewport:{width:1200,height:630}, deviceScaleFactor:1 });
    const addr = server.address();
    for (const slug of argSlugs) {
      const article = fs.readFileSync(path.join(ROOT,'blog',slug,'index.html'),'utf8');
      const h1 = decode(article.match(/<h1>(.*?)<\/h1>/s)?.[1]||'');
      const rubric = decode(article.match(/<div class="meta"><span>(.*?)<\/span>/s)?.[1]||'');
      if (!h1 || !rubric) throw new Error(`${slug}: в статье не найдены H1 или рубрика`);
      const title = h1.replace(/(^|\s)([^\s]{1,2}) /g,'$1$2\u00a0').replace(/ (\d{4})$/,'\u00a0$1');
      const temp = path.join(ROOT,'_og_tmp.html');
      fs.writeFileSync(temp,TPL.replace('{{RUB}}',esc(rubric)).replace('{{TITLE}}',esc(title)),'utf8');
      try {
        await page.goto(`http://127.0.0.1:${addr.port}/_og_tmp.html?${encodeURIComponent(slug)}`,{waitUntil:'networkidle'});
        await page.evaluate(()=>document.fonts.ready);
        await page.evaluate(()=>{const h=document.getElementById('h'),f=document.querySelector('.foot');for(let s=60;s>=34;s-=2){h.style.fontSize=s+'px';if(h.getBoundingClientRect().bottom<f.getBoundingClientRect().top-24)break;}});
        const out=path.join(ROOT,'assets','og',`${slug}.png`);fs.mkdirSync(path.dirname(out),{recursive:true});
        await page.screenshot({path:out,type:'png'});
        const meta=await page.evaluate(()=>({font:getComputedStyle(document.getElementById('h')).fontSize,box:document.getElementById('h').getBoundingClientRect().toJSON()}));
        if (meta.box.bottom>570) throw new Error(`${slug}: заголовок не помещается на обложке`);
        console.log(`${path.relative(ROOT,out)} — PNG 1200×630, заголовок ${meta.font}`);
      } finally { fs.rmSync(temp,{force:true}); }
    }
  } catch(e) { console.error(`og_cover: ${e.message}`); process.exitCode=1; }
  finally { if(browser) await browser.close(); if(server.listening) await new Promise(resolve=>server.close(resolve)); }
})();
