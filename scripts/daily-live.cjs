const fs=require('node:fs')
const assert=require('node:assert/strict')
const queue=require('../data/daily.json')
const {snapshotArticle,assertPublishedArticle,normalize}=require('./daily-expect.cjs')
const origin='https://fluidica.ru'
const slug=process.env.SLUG
const item=queue.find(a=>a.slug===slug)
const key=fs.readdirSync('.').find(f=>/^[a-f0-9]{32}\.txt$/.test(f)).slice(0,-4)
const route='/blog/'+(slug||'chto-takoe-mikroflyuidika')+'/'
const expected=snapshotArticle(fs.readFileSync(route.slice(1)+'index.html','utf8'))
assert.equal(expected.canonical,origin+route)
if(item)assert(expected.faqNames.length>0,'released article has no FAQ')
const get=async path=>{
 const res=await fetch(origin+path,{signal:AbortSignal.timeout(15000)})
 assert.equal(res.status,200,path)
 return res.text()
}
async function live(){
 for(let i=0;i<32;i++){
   try{
     const [home,blog,article,map,robots,token]=await Promise.all(['/','/blog/',route,'/sitemap.xml','/robots.txt','/'+key+'.txt'].map(get))
     assert(home.includes('Fluidica')&&blog.includes('href="'+route+'"'))
     assertPublishedArticle(expected,snapshotArticle(article))
     assert(map.includes('<loc>'+origin+route+'</loc>')&&robots.includes('Sitemap: '+origin+'/sitemap.xml')&&token.trim()===key)
     const hidden=await fetch(origin+'/data/daily.json',{signal:AbortSignal.timeout(12000)})
     assert.equal(hidden.status,404,'queue exposure')
     break
   }catch(e){if(i===31)throw e;console.log(e.message);await new Promise(r=>setTimeout(r,15000))}
 }
 console.log('Live HTTP OK',route)
 if(process.argv.includes('--http'))return
 const browser=await require('playwright-core').chromium.launch({channel:'chrome'})
 try{
   for(const width of [375,1400]){
     const p=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'})
     await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
     for(const path of ['/blog/',route]){
       const res=await p.goto(origin+path,{waitUntil:'load'})
       assert.equal(res.status(),200)
       await p.evaluate(()=>document.fonts.ready)
       assert(await p.locator('h1').isVisible())
       assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path+' overflow '+width)
       if(path===route){
         assert(await p.locator('.article-body p').first().isVisible())
         assertPublishedArticle(expected,snapshotArticle(await p.content()))
         assert.equal(normalize(await p.locator('h1').innerText()),expected.h1)
         if(expected.faqNames.length){
           const faqHeadings=await p.locator('.article-body h2, .article-body h3').evaluateAll(elements=>{
             let inFaq=false
             const questions=[]
             for(const element of elements){
               const text=element.innerText.replace(/\s+/gu,' ').trim()
               if(element.tagName==='H2')inFaq=text==='Частые вопросы'
               else if(inFaq){
                 if(!element.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))throw Error('FAQ heading hidden: '+text)
                 questions.push(text)
               }
             }
             return questions
           })
           assert.deepEqual(faqHeadings,expected.faqNames,'rendered FAQ differs from released article')
         }
       }else if(item)assert(await p.locator('a.blog-card[href="'+route+'"]').first().isVisible())
     }
     console.log('Rendered',width)
     await p.close()
   }
 }finally{await browser.close()}
 if(!item)return
 const res=await fetch('https://yandex.com/indexnow',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({host:'fluidica.ru',key,keyLocation:origin+'/'+key+'.txt',urlList:[origin+route,origin+'/blog/']}),signal:AbortSignal.timeout(30000)})
 console.log('IndexNow',res.status)
 assert([200,202].includes(res.status))
}
live().catch(e=>{console.error(e);process.exitCode=1})
