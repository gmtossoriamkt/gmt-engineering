const fs = require('node:fs');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const sources = require('../drafts/sources.json');
const site = 'https://gmt-engineering.ru';
const read = p => fs.readFileSync(p, 'utf8');
const run = (...args) => execFileSync(process.execPath,args,{stdio:'inherit'});
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const queue = fs.readdirSync('drafts/queue').filter(f=>f.endsWith('.json'))
  .map(f=>JSON.parse(read('drafts/queue/'+f))).sort((a,b)=>a.date.localeCompare(b.date));
for (const key of ['id','slug','date','title','description'])
  assert.equal(new Set(queue.map(a=>a[key])).size,queue.length,'Повтор '+key);
function inventory() {
  const plan=read('content-plan.csv').split('\n'), pending=[], dates=new Map();
  for(const entry of fs.readdirSync('blog',{withFileTypes:true}).filter(x=>x.isDirectory())){
    const file='blog/'+entry.name+'/index.html';
    if (fs.existsSync(file)) dates.set(entry.name,read(file).match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1]);
  }
  for (const a of queue) {
    assert(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.slug) && Number.isInteger(a.id));
    const date=new Date(a.date+'T00:00:00Z');
    assert(date.toISOString().startsWith(a.date) && date.getUTCDay()%6!==0);
    assert(a.sources.every(k=>Object.hasOwn(sources,k)) && a.faq.length>=4 && a.checklist.length>=4);
    const rows=plan.filter(l=>l.startsWith(a.id+','));
    assert.equal(rows.length,1,'Строка плана '+a.id);
    const publishedSlug=rows[0].match(/,(?:pr|done),https:\/\/gmt-engineering\.ru\/blog\/([a-z0-9-]+)\/,/)?.[1];
    if (publishedSlug && dates.has(publishedSlug)) {
      assert(dates.get(publishedSlug),'У опубликованной статьи нет даты '+a.id);
    } else {
      assert(!dates.has(a.slug) && rows[0].includes(',todo,,'),'Конфликт темы '+a.id);
      pending.push(a);
    }
  }
  return {pending,dates};
}
function select(now=new Date()){
  const msk=new Date(now.getTime()+3*3600000);
  const day=msk.toISOString().slice(0,10);
  const {pending,dates}=inventory();
  const today=[...dates].find(([,d])=>d===day)?.[0];
  const next=msk.getUTCDay()%6 && msk.getUTCHours()>=11 && !today && pending[0]?.date<=day ? pending[0] : null;
  return {next,day,remaining:pending.length,today:queue.find(a=>a.slug===today)?.slug};
}
function publish(a,day) {
  const {id,slug,title,description,service}=a, metro=id<=25;
  const url='/blog/'+slug+'/', cta='/uslugi/'+service+'/#contact';
  assert(!fs.existsSync('blog/'+slug) && day>=a.date);
  const toc=[['method',a.section],['example','Практический пример'],['faq','Частые вопросы'],['sources','Документы и источники']];
  const links=a.sources.map(k=>sources[k]);
  if(id===42||id===43) links.push(['Единая информационная система закупок','https://zakupki.gov.ru/']);
  if(id===28||id===33) links.push(['Реестр российского ПО','https://reestr.digital.gov.ru/']);
  const body=[
    '<div class="summary"><strong>Коротко</strong> '+esc(a.summary)+'</div>',
    '<h2 id="method">'+esc(a.section)+'</h2>',
    '<p>'+esc(a.reason)+'</p><p>'+esc(a.action)+'</p>',
    '<h3>Что проверить по шагам</h3><ol>'+a.checklist.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol>',
    '<h2 id="example">Практический пример</h2><p>'+esc(a.example)+'</p><p>'+esc(a.conclusion)+'</p>',
    '<h2 id="faq">Частые вопросы</h2>{FAQ}',
    '<h2 id="sources">Документы и источники</h2><ul>'+links.map(([name,href])=>'<li><a href="'+href+'">'+esc(name)+'</a></li>').join('')+'</ul>',
    metro?'':'<p>Подробнее о локализации медицинских изделий — <a href="https://med-local.ru/">Медлокал</a>.</p>',
    '<div class="cta"><h2>Обсудите прибор с инженером</h2><p>Пришлите назначение прибора, состав и текущую стадию проекта. Поможем определить, что доработать и как проверить результат.</p><a class="btn btn-cta" href="'+cta+'">Обсудить задачу</a></div>'
  ].join('\n      ');
  const prev=queue.filter(b=>b.id<id && fs.existsSync('blog/'+b.slug+'/index.html')).at(-1);
  const related=[metro?['Испытания для утверждения типа СИ','Подготовка прибора','/blog/ispytaniya-utverzhdenie-tipa-si/']:
    ['Разработка прибора под ключ','От требований до серии','/blog/razrabotka-pribora-pod-klyuch/'],
    prev?[prev.title,prev.description,'/blog/'+prev.slug+'/']:['Методика поверки','Как подготовить документ','/blog/metodika-poverki-razrabotka/'],
    ['Как оценить стоимость проекта','Этапы и бюджет','/stoimost/']];
  const config={slug,title,h1:title,crumb:title,desc:description,card:description,body,toc,related,faq:a.faq,
    date:day,date_ru:new Date(day).toLocaleDateString('ru-RU',{timeZone:'UTC',day:'numeric',month:'long'})+' '+day.slice(0,4),
    read:3,cta_href:cta,toc_btn:'Обсудить прибор',rubric:metro?'Сертификация и метрология':'Локализация и госзакупки'};
  const tmp='drafts/.render.json';
  fs.writeFileSync(tmp,JSON.stringify(config));
  try {run('scripts/new_article.js',tmp,'--template','blog/priznanie-utverzhdeniya-tipa-si-eaes/index.html');}
  finally {fs.unlinkSync(tmp);}
  const file='blog/'+slug+'/index.html';
  fs.writeFileSync(file,read(file).replace('<span>3 минут</span>','<span>3 минуты</span>'));
  run('scripts/add_blog_card.js','--slug',slug,'--tags',metro?'sert':'lokal','--home-title',title,'--home-desc',description);
  fs.writeFileSync('content-plan.csv',read('content-plan.csv').split('\n').map(l=>l.startsWith(id+',')?
    l.replace(',todo,,',',done,'+site+url+','):l).join('\n'));
  inventory();
}
if(require.main===module){
  const {next,day,remaining,today}=select();
  const release=process.argv.includes('--publish');
  if(release && next) {
    publish(next,day);
    run('scripts/og_cover.js',next.slug);
    run('scripts/check_blog.js','--render','/','/blog/','/blog/'+next.slug+'/');
  }
  const result={slug:next?.slug||'',remaining:remaining-Number(release&&!!next),today:today||''};
  console.log(day,result);
  if(process.env.GITHUB_OUTPUT)for(const [key,value] of Object.entries(result))
    fs.appendFileSync(process.env.GITHUB_OUTPUT,key+'='+value+'\n');
}
module.exports={queue,inventory,select,publish,run};
