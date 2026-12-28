const fs = require('node:fs')
const assert = require('node:assert/strict')
const queue = require('../data/daily.json')
const read = p => fs.readFileSync(p,'utf8')
const base = 'https://fluidica.ru'
const url = a => '/blog/'+a.slug+'/'
const page = a => url(a).slice(1)+'index.html'
const sources = {
 h:['Гидравлическая модель сети каналов, RSC Advances','https://pubs.rsc.org/en/content/articlehtml/2018/ra/c8ra05531a'],
 n:['NIST — гравиметрическое измерение малых расходов','https://www.nist.gov/laboratories/tools-instruments/gravimetric-standard-liquid-micro-flow'],
 c:['Оборудование и чертежи портов microfluidic ChipShop','https://www.microfluidic-chipshop.com/wp-content/uploads/2019/10/Lab-on-a-Chip-Catalogue-10-2019.pdf'],
 f:['Fluigent — управление давлением и расходом','https://www.fluigent.com/research/instruments/pressure-flow-controllers/mfcs-series/'],
 p:['Booeshaghi и соавторы — устройство Poseidon','https://www.nature.com/articles/s41598-019-48815-9'],
 o:['Документация микроскопа OpenFlexure','https://openflexure.org/projects/microscope/documentation'],
 m:['Lab on a Chip — автоматизация последовательностей MiSA','https://pubs.rsc.org/en/content/articlelanding/2025/lc/d5lc00551e'],
 t:['Lab on a Chip — прототипирование с помощью микроскопа','https://pubs.rsc.org/en/content/articlehtml/2025/lc/d5lc00181a'],
 g:['Garstecki и соавторы — капли в Т-образном узле','https://pubs.rsc.org/en/content/articlelanding/2006/lc/b510841a'],
 b:['Macosko и соавторы — анализ отдельных клеток в каплях','https://pubmed.ncbi.nlm.nih.gov/26000488/'],
 d:['Lee и соавторы — совместимость ПДМС с растворителями','https://pubs.acs.org/doi/abs/10.1021/ac0346712'],
 s:['Fluigent SDK — поддерживаемые устройства и интерфейсы','https://github.com/Fluigent/fgt-SDK']
}
const categories={'pumps/syringe':'Шприцевые насосы',stations:'Микрофлюидные станции',microscopes:'Микроскопы',kits:'Наборы для сборки',chips:'Микрофлюидные чипы',services:'Услуги лаборатории',consumables:'Расходные материалы','import-substitution':'Подборка по импортозамещению'}
const links = [
 ['chto-takoe-mikroflyuidika','Введение в микрофлюидику'],
 ['kak-vybrat-shpricevye-nasosy-cheklist-parametrov','Выбор шприцевого насоса'],
 ['kalibrovka-i-validaciya-shpricevyh-nasosov','Калибровка насоса'],
 ['avtomatizaciya-shpricevyh-nasosov-integraciya-v-stend','Управление насосом'],
 ['shpricevye-nasosy-svoimi-rukami-ili-gotovyy-pribor','Самостоятельная сборка насоса'],
 ['shpricevye-nasosy-single-cell-kapelnaya-mikroflyuidika','Насосы и капельная микрофлюидика'],
 ['cheklist-priemki-shpricevyh-nasosov-pri-postavke','Приёмка насоса'],
 ['tipichnye-oshibki-shpricevye-nasosy','Ошибки при работе с насосом']
]
const topics = [[2,1],[1,3],[4,1],[4,3],[4,1],[5,3],[7,2],[1,6],[7,6],[2,7],[3,7],[1,4],[6,2],[1,7],[3,6],[2,5],[3,2],[3,4],[1,5],[5,2]]
const esc = s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function replace(s,pattern,v){
 const out=s.replace(pattern,()=>v)
 assert.notEqual(s,out,String(pattern))
 return out
}
function render(a,date){
 const i=queue.indexOf(a)
 const template=read('blog/chto-takoe-mikroflyuidika/index.html')
 const href=base+url(a), title=esc(a.title), desc=esc(a.description)
 const day=new Date(date).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).replace(/\s*г\.$/,'')
 const minutes='~'+Math.ceil(JSON.stringify(a).split(/\s+/).length/135)+' мин чтения'
 const graph=JSON.parse(template.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph']
 const article={...graph[0],headline:a.title,description:a.description,datePublished:date,dateModified:date,mainEntityOfPage:{'@type':'WebPage','@id':href}}
 graph[1].itemListElement[2]={...graph[1].itemListElement[2],name:a.title,item:href}
 const faq={'@type':'FAQPage',mainEntity:a.faq.map(([name,text])=>({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}}))}
 const ld=JSON.stringify({'@context':'https://schema.org','@graph':[article,graph[1],faq]},null,2).replaceAll('<','\\u003c')
 let html=template.replace(/<title>.*?<\/title>/,'<title>'+title+' — Fluidica</title>')
 .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]+"/g,'$1'+desc+'"')
 .replace(/(<meta property="og:title" content=")[^"]+"/,'$1'+title+' — Fluidica"')
 .replaceAll(base+'/blog/chto-takoe-mikroflyuidika/',href)
 .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/,'<script type="application/ld+json">'+ld+'</script>')
 .replace('</style>','.article-wrap,.hero-inner,.blog-card{overflow-wrap:anywhere} .article-body h2{line-height:1.22} </style>')
 const related=[0,...topics[i]].map(k=>links[k])
 const previous=queue.slice(0,i).filter(x=>fs.existsSync(page(x))).sort((x,y)=>Number(y.catalog===a.catalog)-Number(x.catalog===a.catalog)).slice(0,2)
 const cat='<a class="inline-link" href="/'+a.catalog+'/">'+categories[a.catalog]+'</a>'
 const body=[
 '<nav class="breadcrumb" aria-label="Хлебные крошки"><a href="/">Главная</a><span>/</span><a href="/blog/">Блог</a><span>/</span><span>'+a.tag+'</span></nav>',
 '<span class="eyebrow">'+a.tag+'</span><h1>'+title+'</h1><p class="hero-sub">'+desc+'</p>',
 '<div class="article-meta"><span>'+day+'</span><span>'+minutes+'</span><span>'+(+a.id>=61?'Микрофлюидные чипы':'Микрофлюидика')+'</span></div></div></section>',
 '<section class="article-body"><div class="article-wrap"><p>'+esc(a.intro)+'</p>',
 ...a.sections.map(([h,p])=>'<h2>'+esc(h)+'</h2><p>'+esc(p)+'</p>'),
 '<h2>'+esc(a.list[0])+'</h2><ul>'+a.list.slice(1).map(t=>'<li><span>'+esc(t)+'</span></li>').join('')+'</ul>',
 '<h2>Частые вопросы</h2>',...a.faq.map(([q,r])=>'<h3>'+esc(q)+'</h3><p>'+esc(r)+'</p>'),
 '<h2>Главное</h2><p>'+esc(a.summary)+'</p><p>По теме — '+cat+'.</p>',
 '<h2 id="sources">Источники</h2><ol>'+a.refs.map(k=>'<li><span><a class="inline-link" target="_blank" rel="noopener" href="'+sources[k][1]+'">'+sources[k][0]+'</a></span></li>').join('')+'</ol>',
 '<div class="article-cta" data-reveal><div class="placeholder-title">Обсудить оснащение лаборатории?</div><p>Укажите задачу и оборудование, которое уже есть. Поможем подобрать совместимые компоненты.</p><a href="/#request" class="btn-primary">Оставить заявку</a></div></div></section>',
 '<section class="related"><div class="article-wrap"><div class="related-title">Читать дальше</div><div class="related-links">',
 ...[...related,...previous.map(x=>[x.slug,x.title])].map(([s,t])=>'<a href="/blog/'+s+'/">'+esc(t)+'</a>'),
 cat,'<a href="/blog/">Все статьи блога</a></div></div></section>'
 ].join('\n')
 html=replace(html,/<article>[\s\S]*?<\/article>/,'<article><section class="hero"><div class="hero-inner">'+body+'</article>')
 const card='<a href="'+url(a)+'" class="blog-card"><div class="blog-card-meta"><span>'+day+'</span><span>'+minutes+'</span><span>'+a.tag+'</span></div><h3 class="blog-card-title">'+title+'</h3><p class="blog-card-excerpt">'+desc+'</p><span class="blog-card-link">Читать статью →</span></a>'
 return {html,card}
}
const weekday = d=>[1,2,3,4,5].includes(new Date(d).getUTCDay())
const unique = (s,token)=>s.split(token).length-1
function publish(now,simulate=false){
 const day=now.slice(0,10)
 let blog=read('blog/index.html'), xml=read('sitemap.xml'), plan=read('content-plan.csv')
 const pending=[]
 const seen=new Set()
 let today
 for(const a of queue){
   assert(/^[a-z0-9-]+$/.test(a.slug)&&/^\d+$/.test(a.id)&&weekday(a.date))
   for(const v of [a.slug,a.date,a.id,a.title,a.description]){assert(!seen.has(v),v);seen.add(v)}
   const row=plan.split(/\r?\n/).find(l=>l.startsWith(a.id+','))
   const done=fs.existsSync(page(a))
   assert.equal(unique(blog,'href="'+url(a)+'" class="blog-card"'),Number(done),a.slug)
   assert.equal(unique(xml,'<loc>'+base+url(a)+'</loc>'),Number(done),a.slug)
   if(done){
     assert(row.includes(',done,'+base+url(a)+','))
     const published=read(page(a)).match(/"datePublished"\s*:\s*"([\d-]+)"/)[1]
     assert(published>=a.date)
     if(published===day) today=a
   }else{
     assert(row?.includes(',todo,,'),a.id)
     assert(!blog.includes('>'+esc(a.title)+'</h3>'))
     pending.push(a)
   }
 }
 const a=pending[0]
 const already=fs.readdirSync('blog').some(s=>{
   const f='blog/'+s+'/index.html'
   return fs.existsSync(f)&&new RegExp('"datePublished"\\s*:\\s*"'+day).test(read(f))
 })
 if(today||already||!a||day<a.date||!weekday(day)||now.slice(11,16)<'11:00')return {remaining:pending.length,slug:today?.slug||'',changed:false}
 const {html,card}=render(a,day)
 assert(!html.includes('Что такое микрофлюидика и где она применяется'))
 assert.equal(unique(html,'<h1>'),1)
 assert(html.includes('rel="canonical" href="'+base+url(a)+'"'))
 assert(html.includes('property="og:url" content="'+base+url(a)+'"'))
 assert.equal(JSON.parse(html.match(/application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].length,3)
 for(const [,link] of html.matchAll(/href="(\/[^"#?]*)/g))if(link!==url(a))assert(fs.existsSync('.'+link+(link.endsWith('/')?'index.html':'')),link)
 const n=unique(blog,'class="blog-card"')+1
 const word=n%100>=11&&n%100<=14?'статей':n%10===1?'статья':[2,3,4].includes(n%10)?'статьи':'статей'
 blog=replace(blog,/<div class="blog-grid">/,'<div class="blog-grid">\n        '+card)
 blog=replace(blog,/\d+ стат(?:ья|ьи|ей) —/,n+' '+word+' —')
 xml=replace(xml,/<url><loc>https:\/\/fluidica.ru\/blog\/<\/loc><lastmod>[^<]+<\/lastmod><\/url>/,
   '<url><loc>'+base+url(a)+'</loc><lastmod>'+day+'</lastmod></url>\n  <url><loc>'+base+'/blog/</loc><lastmod>'+day+'</lastmod></url>')
 const line=plan.split(/\r?\n/).find(l=>l.startsWith(a.id+','))
 plan=replace(plan,line,line.replace(',todo,,',',done,'+base+url(a)+','))
 fs.mkdirSync('blog/'+a.slug)
 fs.writeFileSync(page(a),html,{flag:'wx'})
 for(const [p,s] of Object.entries({'sitemap.xml':xml,'blog/index.html':blog,'content-plan.csv':plan}))fs.writeFileSync(p,s.replace(/\r?\n/g,read(p).includes('\r\n')?'\r\n':'\n'))
 return {remaining:pending.length-1,slug:a.slug,changed:true}
}
if(process.argv[2]==='check'){
 const original=process.cwd()
 const temp=fs.mkdtempSync(require('path').join(require('os').tmpdir(),'fluidica-'))
 try{
   for(const p of fs.readdirSync('.').filter(x=>!x.startsWith('.')))fs.cpSync(p,temp+'/'+p,{recursive:true})
   process.chdir(temp)
   let count=0
   for(const a of queue){
     if(fs.existsSync(page(a)))continue
     assert(!publish(a.date+'T10:59').changed)
     const result=publish(a.date+'T11:00')
     assert.equal(result.slug,a.slug)
     assert(result.changed&&!publish(a.date+'T11:01').changed)
     count++
   }
   console.log('Simulated releases:',count,'cards:',unique(read('blog/index.html'),'class="blog-card"'))
 }finally{process.chdir(original);fs.rmSync(temp,{recursive:true,force:true})}
}else if(process.argv[2]==='release'){
 const result=publish(new Date(Date.now()+10800000).toISOString())
 console.log(result)
 for(const [key,value] of Object.entries(result))fs.appendFileSync(process.env.GITHUB_OUTPUT,key+'='+value+'\n')
}

// Export the actual generator for the network-free live-verifier regression test.
module.exports = { render }
