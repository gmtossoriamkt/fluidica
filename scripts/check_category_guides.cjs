// Network-free browser smoke test of the buyer's selection paths.
// All requests are intercepted and served from the exact checkout; no POST.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright-core')
const solutions = require('../data/pages.json').filter(cfg => cfg.guide)
const thumbnails = require('../data/card_thumbnails.json')
const openSourceProducts = require('../data/products.json').filter(product => product.category_slug === 'new-open-source')
const consumableChipProducts = require('../data/products.json').filter(product => ['consumables', 'chips'].includes(product.category_slug))
const kitSpareProducts = require('../data/products.json').filter(product => ['kits', 'spare-parts'].includes(product.category_slug))
const stationProducts = require('../data/products.json').filter(product => product.category_slug === 'stations')
const microscopeProducts = require('../data/products.json').filter(product => product.category_slug === 'microscopes')
const pumpProducts = require('../data/products.json').filter(product => product.category_slug === 'devices' && product.slug !== 'nasos-1-kanalnyy-v-sbore')
const serviceProducts = require('../data/products.json').filter(product => product.category_slug === 'services' && !['kalibrovka-raskhoda', 'modernizatsiya-nasosa-zakazchika'].includes(product.slug))
const ROOT = path.resolve(__dirname, '..')
const ORIGIN = 'https://fluidica.test'
const MAX_CHAT = 'https://max.ru/u/f9LHodD0cOLDvyS7TfGCuqMQTcuMpF-2LxGuF5nNyXHgZFoFnYUC0KjLnaQ'
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8'
}

// Site-wide footer link consistency, including published articles and legal pages.
function checkContacts() {
  const xml = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8')
  const pagePaths = Array.from(xml.matchAll(/<loc>https:\/\/fluidica\.ru([^<]*)<\/loc>/g), m => m[1])
  pagePaths.push('/privacy/', '/terms/', '/consent/', '/oferta/', '/requisites/', '/404.html')
  const unique = [...new Set(pagePaths)]
  for (const target of unique) {
    const file = path.resolve(ROOT, '.' + target + (target.endsWith('/') ? 'index.html' : ''))
    const html = fs.readFileSync(file, 'utf8')
    assert(html.includes('<a href="' + MAX_CHAT + '" class="icon-link" aria-label="MAX" target="_blank" rel="noopener noreferrer">'), 'MAX footer link missing: ' + target)
    assert(!html.includes('<a href="tel:+79888777295" class="icon-link" aria-label="MAX">'), 'MAX must not dial: ' + target)
    assert(html.includes('href="tel:+79888777295"'), 'separate phone route missing: ' + target)
    const footer = html.match(/<footer\b[\s\S]*?<\/footer>/)?.[0]
    assert(footer, 'footer absent: ' + target)
    for (const [label, href] of [['Насосы', '/devices/'], ['Микроскопы', '/microscopes/'], ['Станции', '/stations/']]) {
      assert(footer.includes('<a href="' + href + '">' + label + '</a>'), 'incorrect catalog footer link: ' + target + ' ' + label)
    }
  }
  return unique.length
}

async function checks() {
  const contactPages = checkContacts()
  let maxChatTransitions = 0
  let footerCatalogVisits = 0
  let searchIntentVisits = 0
  let chipQuoteVisits = 0
  let consumableIntentVisits = 0
  const browser = await chromium.launch({ channel: 'chrome' })
  let visits = 0
  let solutionVisits = 0
  let catalogVisits = 0
  let renderedThumbnails = 0
  let fullPhotoVisits = 0
  let stationDetailVisits = 0
  let serviceDetailVisits = 0
  let microscopeDetailVisits = 0
  let pumpDetailVisits = 0
  let kitSpareDetailVisits = 0
  let consumableChipDetailVisits = 0
  let openSourceDetailVisits = 0
  let commissioningGuideVisits = 0
  const blockedWrites = []
  try {
    for (const width of [320, 768, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 850 }, reducedMotion: 'reduce' })
      await context.route('**/*', async route => {
        const request = route.request()
        if (!['GET', 'HEAD'].includes(request.method())) {
          blockedWrites.push(request.method())
          return route.abort()
        }
        const url = new URL(request.url())
        if (url.origin !== ORIGIN) return route.abort()
        let file = path.resolve(ROOT, '.' + decodeURIComponent(url.pathname))
        if (!file.startsWith(ROOT + path.sep) && file !== ROOT) return route.abort()
        if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html')
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404, body: '' })
        return route.fulfill({ path: file, contentType: TYPES[path.extname(file)] || 'application/octet-stream' })
      })
      // Simulate only the public MAX URL via a local mock; do not reach the messenger.
      await context.route(MAX_CHAT, async route => {
        assert.equal(route.request().method(), 'GET')
        maxChatTransitions++
        await route.fulfill({status: 200, contentType: 'text/html', body: '<title>Mock MAX link</title>'})
      })
      // A test-only existing banner preference; the browser never visits the real origin.
      await context.addInitScript(() => localStorage.setItem('fluidica-cookie-consent', '1'))
      const page = await context.newPage()
      // Product-specific chip quotes: existing allowed names, actual prices and no submit.
      const chipProducts = consumableChipProducts.filter(p => p.category_slug === 'chips')
      await page.goto(ORIGIN + '/')
      await page.locator('#catalog .cat-grid a[href="/chips/"]').click()
      await page.waitForURL(ORIGIN + '/chips/')
      const prices = await page.locator('#products .product-price').allTextContents()
      assert.deepEqual(prices.map(p => Number(p.replace(/[^0-9]/g, ''))), chipProducts.map(p => p.price))
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'chip quote overflow ' + width)
      assert.equal(await page.locator('#chip-request-options article').count(), 3)
      for (const p of chipProducts) {
        await page.goto(ORIGIN + '/chips/')
        const links = page.locator('#chip-request-options a.btn-primary')
        const matching = (await links.evaluateAll(es => es.map(e => e.href))).filter(h => new URL(h).searchParams.get('product') === p.name)
        assert.equal(matching.length, 1)
        const href = new URL(matching[0])
        await page.locator('#chip-request-options a[href="' + href.pathname + href.search + href.hash + '"]').click()
        await page.waitForURL(href.href)
        assert.equal(await page.locator('#rf-task').inputValue(), 'Изделие: ' + p.name)
        await page.locator('#rf-task').fill('Уточнить чертёж и количество')
        assert.equal(await page.locator('#rf-task').inputValue(), 'Уточнить чертёж и количество')
        assert(!(await page.locator('#rf-consent').isChecked()))
        assert(await page.locator('#form-submit-button').isDisabled())
        chipQuoteVisits++
      }
      // Consumable purchase intent: two existing card names, prices, editable
      // request context, and discovery from relevant published blog guides.
      const consumables = consumableChipProducts.filter(p => p.category_slug === 'consumables')
      await page.goto(ORIGIN + '/consumables/')
      const consumablePrices = await page.locator('#products .product-price').allTextContents()
      assert.deepEqual(consumablePrices.map(p => Number(p.replace(/[^0-9]/g, ''))), consumables.map(p => p.price))
      const consumableDesc = await page.locator('meta[name="description"]').getAttribute('content')
      assert(consumableDesc.includes('550') && consumableDesc.includes('3 420') && consumableDesc.includes('660') && consumableDesc.includes('1 100') && consumableDesc.includes('800'))
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'consumables overflow ' + width)
      for (const slug of ['nabor-trubok-assorti-fasovka', 'nabor-shpritsev-luer-lock-assorti']) {
        const p = consumables.find(product => product.slug === slug)
        assert(p)
        await page.goto(ORIGIN + '/consumables/')
        const links = page.locator('#selection .guide-action')
        const matching = (await links.evaluateAll(es => es.map(e => e.href))).filter(h => new URL(h).searchParams.get('product') === p.name)
        assert.equal(matching.length, 1)
        const href = new URL(matching[0])
        await page.locator('#selection a[href="' + href.pathname + href.search + href.hash + '"]').click()
        await page.waitForURL(href.href)
        assert.equal(await page.locator('#rf-task').inputValue(), 'Изделие: ' + p.name)
        await page.locator('#rf-task').fill('Уточнить количество и соединения')
        assert.equal(await page.locator('#rf-task').inputValue(), 'Уточнить количество и соединения')
        assert(!(await page.locator('#rf-consent').isChecked()))
        assert(await page.locator('#form-submit-button').isDisabled())
        consumableIntentVisits++
      }
      for (const path of ['/blog/stoimost-mikroflyuidnoy-ustanovki/', '/blog/obsluzhivanie-i-remont-peristalticheskih-nasosov-posle-uhoda-vendora/']) {
        await page.goto(ORIGIN + path)
        await page.locator('.related-links a[href="/consumables/"]').click()
        await page.waitForURL(ORIGIN + '/consumables/')
        assert(await page.locator('#products .product-card').first().isVisible())
        consumableIntentVisits++
      }
      // Peristaltic buyer intent: home and article discovery, real prices,
      // and product-specific editable quote fields. Never submit.
      const peristaltic = pumpProducts.filter(p => p.slug.startsWith('peristalticheskiy-'))
      await page.goto(ORIGIN + '/')
      await page.locator('#catalog .cat-help a[href="/pumps/peristaltic/"]').click()
      await page.waitForURL(ORIGIN + '/pumps/peristaltic/')
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'peristaltic landing overflow ' + width)
      const peristalticPrices = await page.locator('#products .product-price').allTextContents()
      assert.deepEqual(peristalticPrices.map(p => Number(p.replace(/[^0-9]/g, ''))), peristaltic.map(p => p.price))
      const description = await page.locator('meta[name="description"]').getAttribute('content')
      assert(peristalticPrices.every(p => description.includes(p.trim())))
      for (const p of peristaltic) {
        await page.goto(ORIGIN + '/pumps/peristaltic/')
        const links = page.locator('#model-requests a.btn-primary')
        const matching = (await links.evaluateAll(es => es.map(e => e.href))).filter(h => new URL(h).searchParams.get('product') === p.name)
        assert.equal(matching.length, 1)
        const href = new URL(matching[0])
        await page.locator('#model-requests a[href="' + href.pathname + href.search + href.hash + '"]').click()
        await page.waitForURL(href.href)
        assert.equal(await page.locator('#rf-task').inputValue(), 'Изделие: ' + p.name)
        await page.locator('#rf-task').fill('Уточнить расход и трубку')
        assert.equal(await page.locator('#rf-task').inputValue(), 'Уточнить расход и трубку')
        assert(!(await page.locator('#rf-consent').isChecked()))
        assert(await page.locator('#form-submit-button').isDisabled())
        searchIntentVisits++
      }
      await page.goto(ORIGIN + '/blog/skolko-stoyat-peristalticheskie-nasosy-i-iz-chego-skladyvaetsya-cena/')
      await page.getByRole('link', {name: 'каталоге перистальтических насосов Fluidica'}).click()
      await page.waitForURL(ORIGIN + '/pumps/peristaltic/')
      assert(await page.locator('#model-requests').isVisible())
      searchIntentVisits++
      // Buyer-intent landing links from the home catalog and verified product prices.
      await page.goto(ORIGIN + '/')
      await page.locator('#catalog .cat-help a[href="/pumps/syringe/"]').click()
      await page.waitForURL(ORIGIN + '/pumps/syringe/')
      assert(await page.locator('#catalog-example').innerText().then(s => s.includes('7 200 ₽')))
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'syringe landing overflow ' + width)
      await page.locator('#catalog-example .btn-primary').click()
      await page.waitForURL(ORIGIN + '/product/nasos-1-kanalnyy-v-sbore/')
      assert.equal(Number((await page.locator('.price-card .price-value').innerText()).replace(/[^0-9]/g, '')), 7200)
      searchIntentVisits++
      await page.locator('.hero-actions .btn-primary').click()
      await page.waitForURL(u => u.hash === '#request')
      assert.equal(await page.locator('#rf-task').inputValue(), 'Изделие: Насос 1-канальный в сборе')
      assert(!(await page.locator('#rf-consent').isChecked()))
      assert(await page.locator('#form-submit-button').isDisabled())
      searchIntentVisits++
      await page.goto(ORIGIN + '/product/nasos-1-kanalnyy-v-sbore/')
      await page.locator('#before-order a[href="/pumps/syringe/#flow-calculator"]').click()
      await page.waitForURL(ORIGIN + '/pumps/syringe/#flow-calculator')
      assert(await page.locator('#flow-calculator form').isVisible())
      searchIntentVisits++
      await page.goto(ORIGIN + '/')
      await page.locator('#catalog .cat-grid a[href="/stations/"]').click()
      await page.waitForURL(ORIGIN + '/stations/')
      assert.equal(await page.locator('#products .product-card').count(), 5)
      const stationPrices = await page.locator('#products .product-price').allTextContents()
      assert.deepEqual(stationPrices.map(p => Number(p.replace(/[^0-9]/g, ''))).sort((a,b) => a-b), [60800,64000,67200,72000,88000])
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'station landing overflow ' + width)
      await page.locator('#selection .final-actions a.btn-primary').click()
      await page.waitForURL(u => u.hash === '#request')
      assert.equal(await page.locator('#rf-task').inputValue(), 'Изделие: Микрофлюидные станции')
      assert(!(await page.locator('#rf-consent').isChecked()))
      assert(await page.locator('#form-submit-button').isDisabled())
      searchIntentVisits++
      for (const [entry, target] of [['/', '/devices/'], ['/blog/pervyy-zapusk-mikroflyuidnoy-stantsii/', '/stations/'], ['/product/puskonaladka-na-meste/', '/microscopes/']]) {
        await page.goto(ORIGIN + entry)
        await page.locator('footer a[href="' + target + '"]').click()
        await page.waitForURL(ORIGIN + target)
        assert(await page.locator('h1').isVisible())
        assert(await page.locator('#products a.product-card').count() > 0)
        footerCatalogVisits++
      }
      for (const [route, selector] of [
        ['/', 'footer a.icon-link[aria-label="MAX"]'],
        ['/contacts/', 'main a.contact-link[aria-label="MAX"]']
      ]) {
        await page.goto(ORIGIN + route)
        assert(await page.locator('a[href="tel:+79888777295"]').count() > 0)
        const chat = page.locator(selector)
        assert.equal(await chat.getAttribute('href'), MAX_CHAT)
        assert.equal(await chat.getAttribute('target'), '_blank')
        const [popup] = await Promise.all([context.waitForEvent('page'), chat.click()])
        await popup.waitForURL(MAX_CHAT)
        await popup.waitForLoadState('domcontentloaded')
        assert.equal(await popup.title(), 'Mock MAX link')
        await popup.close()
      }
      const guidePath = '/blog/pervyy-zapusk-mikroflyuidnoy-stantsii/'
      for (const [from, selector, anchor] of [
        ['/stations/', '#selection a[href="' + guidePath + '"]', false],
        ['/services/', '#service-intake a[href="' + guidePath + '#handover"]', true],
        ['/product/puskonaladka-na-meste/', '#before-order a[href="' + guidePath + '#handover"]', true],
        ['/solutions/mikroflyuidika/', '#posts a[href="' + guidePath + '"]', false],
        ['/solutions/generatsiya-kapel/', '#posts a[href="' + guidePath + '"]', false],
        ['/solutions/obuchenie-i-praktikumy/', '#posts a[href="' + guidePath + '"]', false]
      ]) {
        await page.goto(ORIGIN + from)
        const guideLink = page.locator(selector)
        assert.equal(await guideLink.count(), 1, 'missing or duplicate commissioning link: ' + from)
        await guideLink.click()
        await page.waitForURL(ORIGIN + guidePath + (anchor ? '#handover' : ''))
        assert(await page.locator('h1').isVisible())
        if (anchor) assert(await page.locator('#handover').isVisible())
        commissioningGuideVisits++
      }
      await page.goto(ORIGIN + '/404.html')
      assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex')
      await page.locator('.hero-actions a[href="/services/"]').click()
      await page.waitForURL(ORIGIN + '/services/')
      assert(await page.locator('h1').isVisible())
      commissioningGuideVisits++
      const openSourceUrl = ORIGIN + '/new-open-source/'
      await page.goto(openSourceUrl)
      assert.equal(await page.locator('#products a.product-card').count(), openSourceProducts.length)
      assert.equal(await page.locator('#selection .order-guide-card').count(), 3)
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'open-project catalogue overflow ' + width)
      await page.locator('.hero-actions a[href="#products"]').click()
      await page.waitForURL(openSourceUrl + '#products')
      await page.waitForFunction(() => {
        const heading = document.querySelector('#products h2').getBoundingClientRect()
        const header = document.querySelector('header').getBoundingClientRect()
        return heading.top >= header.bottom - 1 && heading.bottom <= innerHeight
      }, null, {timeout: 5000})
      for (const [slug, count] of [['kits', 6], ['consumables', 9], ['spare-parts', 4]]) {
        const url = ORIGIN + '/' + slug + '/'
        await page.goto(url)
        await page.evaluate(() => document.fonts.ready)
        assert.equal(await page.locator('#products a.product-card').count(), count)
        assert.equal(await page.locator('#selection .guide-card').count(), 4)
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), slug + ' overflow ' + width)
        await page.locator('.hero-actions a[href="#products"]').click()
        await page.waitForURL(url + '#products')
        assert(await page.locator('#products h2').isVisible())
        await page.waitForFunction(() => {
          const h = document.querySelector('#products h2').getBoundingClientRect()
          const header = document.querySelector('header').getBoundingClientRect()
          return h.top >= 0 && h.bottom <= innerHeight && h.top >= header.bottom - 1
        }, null, { timeout: 5000 })
        const hrefs = await page.locator('#selection a.guide-action').evaluateAll(elements => elements.map(e => e.getAttribute('href')))
        assert(hrefs.length >= 4, slug + ' has insufficient product request links')
        for (const href of width === 1440 ? hrefs : [hrefs[0]]) {
          const destination = new URL(href, ORIGIN)
          const product = destination.searchParams.get('product')
          assert(product && destination.hash === '#request')
          await page.goto(url)
          await page.locator('#selection a.guide-action').evaluateAll(elements => {
            for (const e of elements) {
              if (e.scrollWidth > e.clientWidth + 1) throw new Error('clipped CTA: ' + e.textContent)
            }
          })
          await page.locator('#selection a.guide-action[href="' + href + '"]').click()
          await page.waitForURL(destination.href)
          assert(await page.locator('#request form').isVisible())
          assert.equal(await page.locator('#rf-task').inputValue(), 'Изделие: ' + product, 'unpreserved product context')
          await page.locator('#rf-task').fill('Уточнить параметры')
          assert.equal(await page.locator('#rf-task').inputValue(), 'Уточнить параметры', 'task must remain editable')
          assert(!(await page.locator('#rf-consent').isChecked()))
          assert(await page.locator('#form-submit-button').isDisabled())
          visits++
        }
        console.log(slug, width, 'px OK')
      }
      for (const cfg of solutions) {
        const url = ORIGIN + '/' + cfg.path + '/'
        await page.goto(url)
        await page.evaluate(() => document.fonts.ready)
        assert.equal(await page.locator('#catalog .product-card').count(), cfg.catalog_links.length)
        assert.equal(await page.locator('#selection .guide-card').count(), cfg.guide.cards.length)
        assert.equal(await page.locator('#posts .blog-card').count(), cfg.articles.length)
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), cfg.path + ' overflow ' + width)
        assert(await page.locator('h1').isVisible())
        await page.locator('.hero-actions a[href="#catalog"]').click()
        await page.waitForURL(url + '#catalog')
        await page.waitForFunction(() => {
          const h = document.querySelector('#catalog h2').getBoundingClientRect()
          const header = document.querySelector('header').getBoundingClientRect()
          return h.top >= 0 && h.bottom <= innerHeight && h.top >= header.bottom - 1
        }, null, { timeout: 5000 })
        const firstProduct = page.locator('#catalog .product-card').first()
        const productPath = await firstProduct.getAttribute('href')
        await firstProduct.click()
        await page.waitForURL(ORIGIN + productPath)
        assert(await page.locator('h1').isVisible())
        catalogVisits++
        const actions = width === 1440 ? ['.hero-actions .btn-primary', '#selection .guide-brief .btn-primary', '.final-actions .btn-primary'] : ['.hero-actions .btn-primary']
        for (const selector of actions) {
          await page.goto(url)
          const action = page.locator(selector)
          const href = await action.getAttribute('href')
          const destination = new URL(href, ORIGIN)
          assert.equal(destination.searchParams.get('product'), cfg.guide.request_product)
          assert.equal(destination.hash, '#request')
          await action.click()
          await page.waitForURL(destination.href)
          assert(await page.locator('#request form').isVisible())
          const expected = cfg.guide.request_product ? 'Изделие: ' + cfg.guide.request_product : ''
          assert.equal(await page.locator('#rf-task').inputValue(), expected)
          await page.locator('#rf-task').fill('Моя лабораторная задача')
          assert.equal(await page.locator('#rf-task').inputValue(), 'Моя лабораторная задача')
          assert(!(await page.locator('#rf-consent').isChecked()))
          assert(await page.locator('#form-submit-button').isDisabled())
          solutionVisits++
        }
        console.log(cfg.path, width, 'px OK')
      }
      for (const catalog of ['devices', 'microscopes', 'stations', 'kits', 'consumables', 'chips', 'pumps/peristaltic']) {
        await page.goto(ORIGIN + '/' + catalog + '/')
        await page.evaluate(() => document.fonts.ready)
        const cards = page.locator('#products a.product-card')
        const count = await cards.count()
        const images = page.locator('#products .product-card .product-thumb')
        assert(count > 0 && await images.count() === count, 'missing preview: ' + catalog)
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), catalog + ' preview overflow at ' + width)
        const selected = width === 1440 ? Array.from({length: count}, (_, i) => i) : [...new Set([0, count - 1])]
        for (const i of selected) {
          const card = cards.nth(i)
          const slug = (await card.getAttribute('href')).split('/')[2]
          const expected = thumbnails[slug]
          assert(expected, 'unrecognized photo: ' + slug)
          const img = images.nth(i)
          assert.equal(await img.getAttribute('loading'), 'lazy')
          assert.equal(await img.getAttribute('decoding'), 'async')
          assert.equal(await img.getAttribute('alt'), '', 'decorative duplicate should not repeat link text')
          assert.equal(Number(await img.getAttribute('width')), expected.width)
          assert.equal(Number(await img.getAttribute('height')), expected.height)
          await img.scrollIntoViewIfNeeded()
          await page.waitForFunction(index => {
            const image = document.querySelectorAll('#products .product-card .product-thumb')[index]
            return image.complete && image.naturalWidth > 0
          }, i, {timeout: 10000})
          const shown = await img.evaluate(el => ({
            src: el.currentSrc, width: el.naturalWidth, height: el.naturalHeight,
            ratio: el.getBoundingClientRect().width / el.getBoundingClientRect().height,
            fit: getComputedStyle(el).objectFit
          }))
          assert.equal(shown.src, ORIGIN + '/' + expected.path)
          assert.equal(shown.width, expected.width)
          assert.equal(shown.height, expected.height)
          assert(Math.abs(shown.ratio - 1.5) < 0.04 && shown.fit === 'contain', 'preview must fit without cropping')
          renderedThumbnails++
        }
        const full = cards.first()
        const productPath = await full.getAttribute('href')
        const productSlug = productPath.split('/')[2]
        await full.click()
        await page.waitForURL(ORIGIN + productPath)
        const hero = page.locator('.hero-media img')
        await page.waitForFunction(() => {
          const image = document.querySelector('.hero-media img')
          return image.complete && image.naturalWidth > 0
        }, null, {timeout: 10000})
        assert.equal(await hero.evaluate(el => el.currentSrc), ORIGIN + '/' + thumbnails[productSlug].source,
          'full-size hero must stay unchanged')
        fullPhotoVisits++
        console.log(catalog, width, 'px preview OK')
      }
      // All five actual stations: follow the visible price card into its
      // individual buyer guide, then the unchanged protected product request.
      for (const product of [...stationProducts, ...serviceProducts, ...microscopeProducts, ...pumpProducts, ...kitSpareProducts, ...consumableChipProducts, ...openSourceProducts]) {
        await page.goto(ORIGIN + (product.slug.startsWith('peristalticheskiy-') ? '/pumps/peristaltic/' : '/' + product.category_slug + '/'))
        const productPath = '/product/' + product.slug + '/'
        if (product.category_slug === 'microscopes') {
          await page.locator('.hero-actions a[href="#products"]').click()
          assert.equal(await page.locator('#selection .microscope-compare li').count(), microscopeProducts.length)
          await page.locator('#selection .microscope-compare a[href="' + productPath + '"]').click()
        } else {
          await page.locator('#products .product-card[href="' + productPath + '"]').click()
        }
        await page.waitForURL(ORIGIN + productPath)
        await page.evaluate(() => document.fonts.ready)
        assert.equal(await page.locator('h1').innerText(), product.name)
        const price = (await page.locator('.price-card .price-value').innerText()).replace(/[^0-9]/g, '')
        assert.equal(Number(price), product.price, 'catalog price must not change')
        assert.equal(await page.locator('#before-order .order-guide-card').count(), 3)
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), product.slug + ' overflow at ' + width)
        await page.locator('.hero-actions a[href="#before-order"]').click()
        await page.waitForURL(ORIGIN + productPath + '#before-order')
        await page.waitForFunction(() => {
          const h = document.querySelector('#before-order h2').getBoundingClientRect()
          const header = document.querySelector('header').getBoundingClientRect()
          return h.top >= 0 && h.bottom <= innerHeight && h.top >= header.bottom - 1
        }, null, {timeout: 5000})
        const action = page.locator('#before-order .btn-primary')
        const destination = new URL(await action.getAttribute('href'), ORIGIN)
        assert.equal(destination.searchParams.get('product'), product.name)
        assert.equal(destination.hash, '#request')
        await action.click()
        await page.waitForURL(destination.href)
        assert.equal(await page.locator('#rf-task').inputValue(), 'Изделие: ' + product.name)
        await page.locator('#rf-task').fill('Уточнить состав и параметры')
        assert.equal(await page.locator('#rf-task').inputValue(), 'Уточнить состав и параметры')
        assert(!(await page.locator('#rf-consent').isChecked()))
        assert(await page.locator('#form-submit-button').isDisabled())
        if (product.category_slug === 'stations') stationDetailVisits++
        else if (product.category_slug === 'services') serviceDetailVisits++
        else if (product.category_slug === 'microscopes') microscopeDetailVisits++
        else if (['kits', 'spare-parts'].includes(product.category_slug)) kitSpareDetailVisits++
        else if (['consumables', 'chips'].includes(product.category_slug)) consumableChipDetailVisits++
        else if (product.category_slug === 'new-open-source') openSourceDetailVisits++
        else pumpDetailVisits++
      }
      console.log('Station, service, microscope, pump, kit, spare, consumable, chip and open-project product guides', width, 'px OK')
      await context.close()
    }
  } finally {
    await browser.close()
  }
  assert.equal(consumableIntentVisits, 12, 'consumables quote and discovery routes at all widths')
  console.log('Consumables quote and discovery routes:', consumableIntentVisits)
  assert.equal(chipQuoteVisits, 9, 'chip quote transitions at all widths')
  console.log('Product-specific chip quote paths:', chipQuoteVisits)
  assert.equal(searchIntentVisits, 21, 'search intent routes at all widths')
  console.log('Search intent and verified price transitions:', searchIntentVisits)
  assert.equal(footerCatalogVisits, 9, 'direct footer catalog transitions')
  console.log('Typed footer catalog links on', contactPages, 'pages; browser transitions:', footerCatalogVisits)
  assert.equal(maxChatTransitions, 6, 'all MAX links are checked at three widths without real network')
  console.log('MAX footer pages checked:', contactPages, '; mocked chat transitions:', maxChatTransitions)
  assert.deepEqual(blockedWrites, [], 'a browser attempted a non-read request')
  console.log('Product request transitions verified:', visits, '; solution request transitions:', solutionVisits, '; catalog transitions:', catalogVisits, '; rendered previews:', renderedThumbnails, '; original product photos:', fullPhotoVisits, '; station detail request transitions:', stationDetailVisits, '; service detail request transitions:', serviceDetailVisits, '; microscope detail request transitions:', microscopeDetailVisits, '; pump detail request transitions:', pumpDetailVisits, '; kit/spare detail request transitions:', kitSpareDetailVisits, '; consumables/chips detail transitions:', consumableChipDetailVisits, '; open-project detail transitions:', openSourceDetailVisits, '; commissioning guide and recovery paths:', commissioningGuideVisits, '; real requests submitted: 0')
}
checks().catch(error => { console.error(error); process.exitCode = 1 })
