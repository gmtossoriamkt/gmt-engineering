const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const root=process.cwd();
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gmt-preview-'));
try {
  for(const name of fs.readdirSync(root)){
    if(!name.startsWith('.') && !['dist','node_modules'].includes(name))
      fs.cpSync(path.join(root,name),path.join(tmp,name),{recursive:true});
  }
  process.chdir(tmp);
  process.env.NODE_PATH=[path.join(root,'node_modules'),process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
  const {inventory,select,publish,run}=require(path.join(tmp,'scripts/queue.js'));
  const {pending,dates}=inventory();
  run('scripts/build_dist.js','dist');
  assert(!fs.existsSync('dist/drafts'));
  for(const a of pending)for(const file of ['dist/index.html','dist/blog/index.html','dist/sitemap.xml'])
    assert(!fs.readFileSync(file,'utf8').includes('/blog/'+a.slug+'/'));
  if(pending.length) {
    const start=new Date(pending[0].date+'T08:00:00Z');
    const last=[...dates.values()].sort().at(-1);
    if(start.toISOString().slice(0,10)<=last)start.setTime(Date.parse(last+'T08:00:00Z')+86400000);
    const slugs=[];
    for(const a of pending){
      while(start.getUTCDay()%6===0 || start.toISOString().slice(0,10)<a.date){
        assert(!select(start).next);
        start.setUTCDate(start.getUTCDate()+1);
      }
      assert(!select(new Date(+start-1000)).next);
      const {next,day}=select(start);
      assert.equal(next?.slug,a.slug);
      publish(next,day);
      assert(!select(new Date(+start+2700000)).next);
      slugs.push(a.slug);
      start.setUTCDate(start.getUTCDate()+1);
    }
    assert.equal(inventory().pending.length,0);
    run('scripts/og_cover.js',...slugs);
    // Isolated preview only. Simulate the day after the last release for sitemap checks.
    fs.writeFileSync('.preview.cjs','const Real=Date;global.Date=class extends Real{constructor(...args){super(...(args.length?args:['+Number(start)+']))}}');
    run('--require','./.preview.cjs','scripts/check_blog.js','--render','/','/blog/',...slugs.map(s=>'/blog/'+s+'/'));
    run('scripts/indexnow.js','--dry-run','--urls',...slugs.map(s=>'https://gmt-engineering.ru/blog/'+s+'/'));
    console.log('Preview OK:',slugs.length);
  }
} finally {
  process.chdir(root);
  fs.rmSync(tmp,{recursive:true,force:true});
}
