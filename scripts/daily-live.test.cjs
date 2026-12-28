const assert = require('node:assert/strict')
const fs = require('node:fs')
const test = require('node:test')
const queue = require('../data/daily.json')
const { render } = require('./daily.cjs')
const { snapshotArticle, assertPublishedArticle, normalize } = require('./daily-expect.cjs')

const read = slug => fs.readFileSync('blog/' + slug + '/index.html', 'utf8')

test('manual release is checked against committed H1 and expanded FAQ, not queue template', () => {
  const item = queue.find(a => a.slug === 'oshibki-mikroflyuidnogo-stenda')
  const article = read(item.slug)
  const expected = snapshotArticle(article)
  assert.notEqual(expected.h1, item.title, 'fixture must have an edited H1')
  assert.notEqual(expected.faqNames.length, item.faq.length, 'fixture must have expanded FAQ')
  assertPublishedArticle(expected, snapshotArticle(article))
  assert.throws(() => assertPublishedArticle(expected, snapshotArticle(article.replace(
    '<h1>' + expected.h1 + '</h1>', '<h1>Чужая статья</h1>'
  ))), /live H1/)
  const stale = snapshotArticle(render(item, item.date).html)
  assert.throws(() => assertPublishedArticle(expected, stale), /live H1/)
})

test('manual release with same H1 and more questions rejects the stale queue FAQ', () => {
  const item = queue.find(a => a.slug === 'sravnenie-stantsiy-rossiya-kitay-es')
  const expected = snapshotArticle(read(item.slug))
  const stale = snapshotArticle(render(item, item.date).html)
  assert.equal(expected.h1, stale.h1)
  assert.notEqual(expected.faqNames.length, stale.faqNames.length)
  assert.throws(() => assertPublishedArticle(expected, stale), /live FAQ/)
})

test('actual generator remains strictly verified for every scheduled template', () => {
  for (const item of queue) {
    const generated = render(item, item.date).html
    const expected = snapshotArticle(generated)
    assert.equal(expected.h1, item.title)
    assert.deepEqual(expected.faqNames, item.faq.map(([name]) => normalize(name)))
    assertPublishedArticle(expected, snapshotArticle(generated))
  }
})

test('rejects missing visible FAQ heading, wrong canonical, or unrelated FAQ', () => {
  const article = read('sravnenie-stantsiy-rossiya-kitay-es')
  const expected = snapshotArticle(article)
  assert.throws(() => snapshotArticle(article.replace(/<h3>[^<]+<\/h3>/, '')), /visible FAQ/)
  assert.throws(() => snapshotArticle(article.replace('Частые вопросы</h2>', 'Убрано</h2>')), /visible FAQ/)
  const canonical = article.replace('rel="canonical" href="' + expected.canonical, 'rel="canonical" href="https://fluidica.ru/blog/wrong/')
  assert.throws(() => assertPublishedArticle(expected, snapshotArticle(canonical)), /live canonical/)
})

test('ordinary fallback article permits its unrelated H3 headings with no FAQPage', () => {
  const expected = snapshotArticle(read('chto-takoe-mikroflyuidika'))
  assert.equal(expected.faqNames.length, 0)
  assertPublishedArticle(expected, snapshotArticle(read('chto-takoe-mikroflyuidika')))
})
