'use strict';
// Exact local checkout, no live submissions or transmission of search text.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const products = require('../data/products.json');
const ROOT = path.resolve(__dirname, '..');
const ORIGIN = 'https://fluidica.test';
const writes = [];
const TYPE = {'.html':'text/html;charset=utf-8','.js':'application/javascript;charset=utf-8','.css':'text/css;charset=utf-8','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
async function contextFor(browser,width,js) {
  const context = await browser.newContext({viewport:{width,height:850},reducedMotion:'reduce',javaScriptEnabled:js});
  await context.route('**/*', async route => {
    const request = route.request();
    if (!['GET','HEAD'].includes(request.method())) {
      writes.push(request.method());
      return route.abort();
    }
    const url = new URL(request.url());
    assert(!url.href.includes('TESTSEARCHPRIVATE98765'), 'search text leaked into request');
    if (url.origin !== ORIGIN) return route.abort();
    let file = path.resolve(ROOT,'.'+decodeURIComponent(url.pathname));
    if (!file.startsWith(ROOT + path.sep) && file!==ROOT) return route.abort();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file=path.join(file,'index.html');
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({status:404,body:''});
    return route.fulfill({path:file,contentType:TYPE[path.extname(file)]||'application/octet-stream'});
  });
  if(js) await context.addInitScript(()=>localStorage.setItem('fluidica-cookie-consent','1'));
  return context;
}
async function checks() {
  const browser=await chromium.launch({channel:'chrome'});
  let visits=0;
  try {
    for(const width of [320,768,1440]){
      const ctx=await contextFor(browser,width,true);
      const page=await ctx.newPage();
      await page.goto(ORIGIN+'/');
      await page.evaluate(()=>document.fonts.ready);
      await page.locator('.hero-actions a[href="#catalog"]').click();
      await page.waitForFunction(()=>document.getElementById('catalog').getBoundingClientRect().top<innerHeight);
      assert.equal(await page.locator('#catalog .cat-grid a').count(),6);
      const details=page.locator('#catalog-search');
      await details.locator('summary').click();
      const input=page.locator('#catalog-search-input');
      const rows=page.locator('#catalog-search-results li');
      const shown=page.locator('#catalog-search-results li:not([hidden])');
      const clear=page.locator('#catalog-search-clear');
      const count=page.locator('#catalog-search-count');
      assert(await input.isVisible());
      assert.equal(await rows.count(),products.length);
      const actual=await rows.evaluateAll(elements=>elements.map(li=>({
        href:li.querySelector('a').getAttribute('href'),
        name:li.querySelector('.catalog-search-item-name').textContent,
        price:li.querySelector('.catalog-search-item-price').textContent
      })));
      assert.deepEqual(actual,products.map(p=>({href:'/product/'+p.slug+'/',name:p.name,price:p.price===null?'Цена по запросу':String(p.price).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' ₽'})));
      assert.equal(await shown.count(),products.length);
      assert.equal(await count.innerText(),'Найдено: '+products.length+' из '+products.length);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'catalog overflows '+width);
      await input.fill('НАСОС 3 КАН');
      assert(await details.locator('a[href="/product/nasos-3-kanalnyy-v-sbore/"]').isVisible());
      assert((await shown.count())>=1&&(await shown.count())<products.length);
      await input.fill('стекол');
      assert(await details.locator('a[href="/product/nabor-predmetnykh-styokol-s-chipami/"]').isVisible());
      await input.fill('УСЛУГИ');
      assert.equal(await shown.count(),products.filter(p=>p.category_slug==='services').length);
      const saved=await page.evaluate(()=>({local:JSON.stringify(localStorage),session:JSON.stringify(sessionStorage),url:location.href}));
      await input.fill('TESTSEARCHPRIVATE98765');
      assert.equal(await shown.count(),0);
      assert(await page.locator('#catalog-search-empty').isVisible());
      assert.equal(await count.innerText(),'Найдено: 0 из '+products.length);
      assert.deepEqual(await page.evaluate(()=>({local:JSON.stringify(localStorage),session:JSON.stringify(sessionStorage),url:location.href})),saved);
      await clear.click();
      assert.equal(await input.inputValue(),'');
      assert(await input.evaluate(el=>el===document.activeElement));
      assert.equal(await shown.count(),products.length);
      await input.fill('микроскоп флуоресцент');
      assert.equal(await shown.count(),1);
      await shown.locator('a').click();
      await page.waitForURL(ORIGIN+'/product/mikroskop-fluorestsentnyy/');
      assert(await page.locator('h1').isVisible());
      assert.equal((await page.locator('.price-value').innerText()).replace(/\D/g,''),'51000');
      const action=page.locator('.hero-actions .btn-primary');
      const target=new URL(await action.getAttribute('href'),ORIGIN);
      await action.click();
      await page.waitForURL(target.href);
      assert.equal(await page.locator('#rf-task').inputValue(),'Изделие: Микроскоп флуоресцентный');
      await page.locator('#rf-task').fill('Уточнить комплектацию');
      assert(!(await page.locator('#rf-consent').isChecked()));
      assert(await page.locator('#form-submit-button').isDisabled());
      visits++;
      await ctx.close();
      console.log('Catalog name/category search → product → request, '+width+' px OK');
    }
    const ctx=await contextFor(browser,320,false);
    const page=await ctx.newPage();
    await page.goto(ORIGIN+'/#catalog');
    await page.locator('#catalog-search summary').click();
    assert.equal(await page.locator('#catalog-search-results li:visible').count(),products.length);
    assert(!(await page.locator('#catalog-search-controls').isVisible()));
    assert(await page.locator('#catalog .cat-grid a').first().isVisible());
    await ctx.close();
    console.log('No-JS: all '+products.length+' ordinary links and categories available.');
  }finally{await browser.close();}
  assert.deepEqual(writes,[]);
  console.log('Catalog search request transitions:',visits,'; products:',products.length,'; real submissions: 0');
}
checks().catch(error=>{console.error(error);process.exitCode=1;});
