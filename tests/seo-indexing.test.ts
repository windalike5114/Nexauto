import test from 'node:test';
import assert from 'node:assert/strict';
import robots from '../app/robots';
import {
  cataloguePageMetadata, privatePageMetadata, productStructuredData,
  publicPageMetadata, serializeStructuredData,
} from '../src/interface/seo';
import { installationGuides } from '../src/interface/installation-guides';

test('search retrieval permits public pages while training and private routes remain excluded', () => {
  const rules = robots().rules;
  const groups = Array.isArray(rules) ? rules : [rules];
  const ruleFor = (agent: string) => groups.find(rule =>
    Array.isArray(rule.userAgent) ? rule.userAgent.includes(agent) : rule.userAgent === agent);
  for (const agent of ['OAI-SearchBot', 'PerplexityBot', 'ChatGPT-User', 'Claude-SearchBot', '*']) {
    const rule = ruleFor(agent);
    assert.ok(rule);
    assert.equal(rule.allow, '/');
    assert.deepEqual(rule.disallow, ['/admin', '/api', '/account', '/auth', '/cart', '/checkout', '/tracking']);
  }
  for (const agent of ['GPTBot', 'CCBot', 'ClaudeBot', 'Bytespider', 'Amazonbot']) {
    assert.equal(ruleFor(agent)?.disallow, '/');
  }
  assert.equal(robots().sitemap, 'https://nexautoparts.co.nz/sitemap.xml');
  assert.deepEqual(privatePageMetadata.robots, { index: false, follow: false });
});

test('catalogue categories have distinct canonicals and private search terms do not enter metadata', () => {
  const filtered = cataloguePageMetadata({ category: 'wipers', q: 'private vehicle note', 'f.driver_length': '24' });
  assert.equal(filtered.alternates?.canonical, 'https://nexautoparts.co.nz/shop?category=wipers');
  assert.deepEqual(filtered.robots, { index: false, follow: true });
  assert.equal(JSON.stringify(filtered).includes('private vehicle note'), false);
  const bulbs = cataloguePageMetadata({ category: 'bulbs', utm_source: 'instagram' });
  assert.equal(bulbs.alternates?.canonical, 'https://nexautoparts.co.nz/shop?category=bulbs');
  assert.equal(bulbs.robots, undefined);
  assert.equal(cataloguePageMetadata({ category: 'unsupported' }).alternates?.canonical,
    'https://nexautoparts.co.nz/shop');
  const product = publicPageMetadata({ title: 'Wiper Pair', description: 'Two blades.', path: '/wipers/WPFP1414' });
  assert.equal(product.alternates?.canonical, 'https://nexautoparts.co.nz/wipers/WPFP1414');
  assert.deepEqual(product.title, { absolute: 'Wiper Pair | NexAutoParts' });
});

const product = {
  name: 'Front wiper pair', description: 'Two front blades.', sku: 'WPFP1414',
  category: 'Wiper Blades', path: '/wipers/WPFP1414', images: ['/products/wiper.png'],
  price: 53.99, purchasable: true, inventoryQuantity: 2,
};

test('product search data uses actual price and stock and omits offers with unknown availability', () => {
  const available = productStructuredData(product);
  assert.equal(available.offers?.price, 53.99);
  assert.equal(available.offers?.priceCurrency, 'NZD');
  assert.equal(available.offers?.availability, 'https://schema.org/InStock');
  assert.deepEqual(available.image, ['https://nexautoparts.co.nz/products/wiper.png']);
  assert.equal(productStructuredData({ ...product, purchasable: false, inventoryQuantity: 0 })
    .offers?.availability, 'https://schema.org/OutOfStock');
  assert.equal(productStructuredData({ ...product, purchasable: false }).offers, undefined);
  assert.equal(productStructuredData({ ...product, price: Number.NaN }).offers, undefined);
  assert.equal(productStructuredData({ ...product, price: 0 }).offers, undefined);
  const external = 'https://images.example.com/wiper.jpg';
  assert.deepEqual(productStructuredData({ ...product, images: [external] }).image, [external]);
});

test('structured data cannot terminate its script element', () => {
  const value = { name: '</script><script>alert(1)</script>' };
  const serialized = serializeStructuredData(value);
  assert.equal(serialized.includes('<'), false);
  assert.deepEqual(JSON.parse(serialized), value);
});

test('installation centre includes 18 unique approved videos without introducing new pages', () => {
  assert.equal(installationGuides.length, 18);
  assert.equal(new Set(installationGuides.map(guide => guide.videoUrl)).size, 18);
  assert.deepEqual(installationGuides.map(guide => guide.number),
    Array.from({ length: 18 }, (_, index) => String(index + 1).padStart(2, '0')));
  assert.equal(installationGuides.find(guide => guide.number === '09')?.videoUrl,
    'https://youtu.be/p_xHnEMuZyA');
  assert.equal(installationGuides.find(guide => guide.number === '18')?.armType,
    '19 mm Push Button (Style 2)');
  for (const guide of installationGuides) assert.equal(new URL(guide.videoUrl).hostname, 'youtu.be');
});
