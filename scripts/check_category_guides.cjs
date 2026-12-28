// Network-free browser smoke test of the buyer's selection paths.
// All requests are intercepted and served from the exact checkout; no POST.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright-core')
const ROOT = path.resolve(__dirname, '..')
const ORIGIN = 'https://fluidica.test'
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

async function checks() {
  const browser = await chromium.launch({ channel: 'chrome' })
  let visits = 0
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
      // A test-only existing banner preference; the browser never visits the real origin.
      await context.addInitScript(() => localStorage.setItem('fluidica-cookie-consent', '1'))
      const page = await context.newPage()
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
      await context.close()
    }
  } finally {
    await browser.close()
  }
  assert.deepEqual(blockedWrites, [], 'a browser attempted a non-read request')
  console.log('Product request transitions verified:', visits, '; real requests submitted: 0')
}
checks().catch(error => { console.error(error); process.exitCode = 1 })
