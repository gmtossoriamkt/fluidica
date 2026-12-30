// Browser regression of local blog search and the existing five-card toggle.
// Uses only local files through a synthetic origin; all external / non-GET
// requests are blocked, including any form submission or analytics transmission.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright-core')
const ROOT = path.resolve(__dirname, '..')
const ORIGIN = 'https://fluidica.test'
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.webp': 'image/webp', '.png': 'image/png'
}
const normalize = text => text.normalize('NFKC').toLocaleLowerCase('ru-RU')
  .replace(/ё/g, 'е').replace(/[-‐‑‒–—−]/g, ' ').replace(/\s+/g, ' ').trim()
const blogUrl = ORIGIN + '/blog/'
const writes = []

async function contextFor(browser, width, javaScriptEnabled) {
  const context = await browser.newContext({ viewport: { width, height: 850 }, reducedMotion: 'reduce', javaScriptEnabled })
  await context.route('**/*', async route => {
    const request = route.request()
    if (!['GET', 'HEAD'].includes(request.method())) {
      writes.push(request.method())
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
  if (javaScriptEnabled) await context.addInitScript(() => localStorage.setItem('fluidica-cookie-consent', '1'))
  return context
}

async function check() {
  const browser = await chromium.launch({channel: 'chrome'})
  let checked = 0
  let total
  try {
    for (const width of [320, 768, 1440]) {
      const ctx = await contextFor(browser, width, true)
      const page = await ctx.newPage()
      await page.goto(blogUrl)
      await page.evaluate(() => document.fonts.ready)
      assert(await page.locator('#blog-search').isVisible())
      const cards = page.locator('#blog-posts .blog-card')
      const visible = page.locator('#blog-posts .blog-card:not([hidden])')
      const more = page.locator('.blog-more button')
      const input = page.locator('#blog-search-input')
      const clear = page.locator('#blog-search-clear')
      const count = page.locator('#blog-search-count')
      total = await cards.count()
      assert(total > 5)
      assert.equal(await visible.count(), 5)
      assert.equal(await count.innerText(), 'Показано: 5 из ' + total)
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'search overflow at ' + width)

      await more.click()
      assert.equal(await visible.count(), total)
      assert.equal(await more.getAttribute('aria-expanded'), 'true')
      await more.click()
      assert.equal(await visible.count(), 5)
      assert.equal(await more.getAttribute('aria-expanded'), 'false')

      // Multiple case-insensitive terms from title + description, including
      // a published article outside a potentially future first-five list.
      await input.fill('МИКРОФЛЮИДНЫЕ СТАНЦИИ КОМПЛЕКТНОСТЬ')
      const latest = page.locator('a.blog-card[href="/blog/sravnenie-stantsiy-rossiya-kitay-es/"]')
      assert(await latest.isVisible())
      const texts = await visible.evaluateAll(elements => elements.map(e =>
        e.querySelector('.blog-card-title').textContent + ' ' + e.querySelector('.blog-card-excerpt').textContent))
      assert(texts.length > 0 && texts.every(text =>
        ['микрофлюидные', 'станции', 'комплектность'].every(term => normalize(text).includes(term))))
      assert.equal(await count.innerText(), 'Найдено: ' + texts.length + ' из ' + total)
      assert(!(await more.isVisible()))
      assert.equal(page.url(), blogUrl)

      await input.fill('РАСЧЕТ')
      assert(await page.locator('a.blog-card[href="/blog/kapli-single-cell-kak-chitat-dannye/"]').isVisible(), 'ё/е normalization')
      await input.fill('qqq-no-such-laboratory-article-000000')
      assert.equal(await visible.count(), 0)
      assert(await page.locator('#blog-search-empty').isVisible())
      assert(!(await more.isVisible()))
      await clear.click()
      assert.equal(await input.inputValue(), '')
      assert.equal(await visible.count(), 5)
      assert(!(await page.locator('#blog-search-empty').isVisible()))
      assert(await input.evaluate(element => document.activeElement === element))
      assert(await clear.isDisabled())

      await more.click()
      assert.equal(await visible.count(), total)
      await input.fill('КИТАЯ')
      assert((await visible.count()) > 0 && (await visible.count()) < total)
      await clear.click()
      assert.equal(await visible.count(), total, 'clear restores the earlier expanded state')
      await more.click()
      assert.equal(await visible.count(), 5)
      await input.fill('микрофлюидные станции комплектность')
      assert.equal(page.url(), blogUrl, 'search term must not change URL')
      await latest.click()
      await page.waitForURL(ORIGIN + '/blog/sravnenie-stantsiy-rossiya-kitay-es/')
      assert(await page.locator('h1').isVisible())
      await page.goto(blogUrl)
      await page.locator('#blog-search-input').fill('калибровка расхода валидация')
      const calibration = page.locator('a.blog-card[href="/blog/kalibrovka-rashoda-mikroflyuidika/"]')
      assert(await calibration.isVisible(), 'calibration card discoverable')
      await calibration.click()
      await page.waitForURL(ORIGIN + '/blog/kalibrovka-rashoda-mikroflyuidika/')
      await page.evaluate(() => document.fonts.ready)
      assert(await page.locator('h1').isVisible())
      assert.equal(await page.locator('.seo-table-wrap table').count(), 3)
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'calibration article overflow at ' + width)
      const calibrationCta = page.locator('.article-cta .btn-primary')
      const href = await calibrationCta.getAttribute('href')
      const dest = new URL(href, ORIGIN)
      assert.equal(dest.searchParams.get('product'), 'Калибровка расхода')
      assert.equal(dest.hash, '#request')
      await calibrationCta.click()
      await page.waitForURL(dest.href)
      assert(await page.locator('#request').isVisible())
      checked++
      console.log('Blog search', width, 'px, all scenarios OK, articles:', total)
      await ctx.close()
    }

    const noJsContext = await contextFor(browser, 320, false)
    const noJs = await noJsContext.newPage()
    await noJs.goto(blogUrl)
    assert.equal(await noJs.locator('.blog-grid a.blog-card').count(), total)
    assert.equal(await noJs.locator('.blog-grid a.blog-card:visible').count(), total)
    assert(!(await noJs.locator('#blog-search').isVisible()))
    assert(!(await noJs.locator('.blog-more').isVisible()))
    console.log('No JavaScript: all', total, 'article links visible')
    await noJsContext.close()
  } finally {
    await browser.close()
  }
  assert.deepEqual(writes, [], 'browser attempted a non-read request')
  console.log('Blog search responsive viewports:', checked, '; external data/submissions: 0')
}
check().catch(error => { console.error(error); process.exitCode = 1 })
