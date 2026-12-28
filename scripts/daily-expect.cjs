// Expectations must come from the actual release artifact, not the editorial queue:
// a manually expanded article can legitimately have a different H1 and FAQ.
const assert = require('node:assert/strict')

const normalize = value => value.replace(/\s+/gu, ' ').trim()
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const htmlText = value => normalize(value.replace(/<[^>]+>/g, '').replace(
  /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,
  (entity, name) => name.startsWith('#')
    ? String.fromCodePoint(name.startsWith('#x') || name.startsWith('#X')
      ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10))
    : entities[name.toLowerCase()] ?? entity
))

// The site's controlled article template has one H1, one .article-body section,
// and FAQ questions as H3 beneath the "Частые вопросы" H2.
function snapshotArticle(html) {
  const headings = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)]
  assert.equal(headings.length, 1, 'article must have exactly one H1')
  const h1 = htmlText(headings[0][1])
  assert(h1, 'article H1 is empty')

  const canonicalTags = [...html.matchAll(/<link\b[^>]*\brel=["']canonical["'][^>]*>/gi)]
  assert.equal(canonicalTags.length, 1, 'article must have exactly one canonical')
  const canonical = canonicalTags[0][0].match(/\bhref=["']([^"']+)["']/i)?.[1]
  assert(canonical, 'article canonical URL missing')

  const body = html.match(/<section\b[^>]*\bclass=["'][^"']*\barticle-body\b[^"']*["'][^>]*>([\s\S]*?)<\/section>/i)?.[1]
  assert(body, 'article body missing')
  let inFaq = false
  let faqSection = false
  const visibleFaq = []
  for (const [, level, inner] of body.matchAll(/<h([23])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) {
    const text = htmlText(inner)
    if (level === '2') {
      inFaq = text === 'Частые вопросы'
      if (inFaq) {
        assert(!faqSection, 'multiple FAQ headings')
        faqSection = true
      }
    } else if (inFaq) {
      visibleFaq.push(text)
    }
  }
  const graph = [...html.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
    .flatMap(([, value]) => {
      const parsed = JSON.parse(value)
      return parsed['@graph'] || [parsed]
    })
  const faq = graph.filter(node => node?.['@type'] === 'FAQPage')
  assert(faq.length <= 1, 'multiple FAQPage entities')
  let faqNames = []
  if (faq.length) {
    assert(faqSection, 'FAQPage has no visible FAQ section')
    assert(Array.isArray(faq[0].mainEntity) && faq[0].mainEntity.length > 0, 'empty FAQPage')
    faqNames = faq[0].mainEntity.map(q => {
      assert.equal(q['@type'], 'Question')
      assert.equal(typeof q.name, 'string')
      assert.equal(q.acceptedAnswer?.['@type'], 'Answer')
      assert.equal(typeof q.acceptedAnswer?.text, 'string')
      assert(q.name.trim() && q.acceptedAnswer.text.trim(), 'empty question/answer')
      return normalize(q.name)
    })
    assert.equal(new Set(faqNames).size, faqNames.length, 'duplicate FAQ questions')
    assert.deepEqual(visibleFaq, faqNames, 'visible FAQ headings differ from FAQPage')
  } else {
    assert(!faqSection, 'visible FAQ section has no FAQPage')
  }
  return { h1, canonical, faqNames }
}

function assertPublishedArticle(expected, actual) {
  assert.equal(actual.canonical, expected.canonical, 'live canonical differs from released article')
  assert.equal(actual.h1, expected.h1, 'live H1 differs from released article')
  assert.deepEqual(actual.faqNames, expected.faqNames, 'live FAQ differs from released article')
}

module.exports = { snapshotArticle, assertPublishedArticle, normalize }
