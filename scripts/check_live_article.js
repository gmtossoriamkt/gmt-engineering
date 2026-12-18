
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const site = 'https://gmt-engineering.ru';
const slug = process.argv[2];
assert(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug ?? ''));
const article = '/blog/' + slug + '/';

async function check() {
  for (const [url, marker] of [
    ['/sitemap.xml', '<loc>' + site + article + '</loc>'],
    ['/blog/', 'href="' + article + '"'],
    ['/', 'href="' + article + '"'],
  ]) {
    const response = await fetch(site + url, { signal: AbortSignal.timeout(20000) });
    assert.equal(response.status, 200, url);
    assert((await response.text()).includes(marker), 'Нет ссылки на статью в ' + url);
  }
  const browser = await chromium.launch();
  try {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const response = await page.goto(site + article, { waitUntil: 'domcontentloaded' });
      assert.equal(response.status(), 200);
      assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), site + article);
      assert(await page.locator('h1').isVisible());
      assert(await page.locator('article .faq').count() === 1);
      assert(await page.locator('article .cta a').count() === 1);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.close();
    }
  } finally {
    await browser.close();
  }
  console.log('Проверены опубликованная статья, блог, главная и sitemap.xml.');
}
check().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
