// Regression check: query values never become task text, and manual text wins.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const script = read('assets/inquiry-context.js');
const routes = [
  ['zamena-ekb-lokalizaciya', '/uslugi/skhemotekhnika/', 'ekb-audit', 2, 'Нужен аудит ЭКБ и подбор вариантов замены импортных компонентов.'],
  ['reestr-rossiyskogo-po-pribora', '/uslugi/prikladnoe-po/', 'software-audit', 2, 'Нужен аудит программного обеспечения прибора.'],
  ['razrabotka-proshivki', '/uslugi/proshivki/', 'firmware', 2, 'Нужно оценить разработку или доработку прошивки прибора.'],
  ['faq-po-razrabotke-proshivok', '/uslugi/proshivki/', 'firmware', 2, 'Нужно оценить разработку или доработку прошивки прибора.'],
  ['vstroennoe-po-sredstv-izmereniy', '/uslugi/proshivki/', 'measurement-firmware', 2, 'Нужно обсудить встроенное ПО средства измерений.'],
  ['razrabotka-pribora-pod-klyuch', '/uslugi/razrabotka-pribora/', 'new-device', 2, 'Нужно оценить разработку нового прибора под ключ.'],
  ['metodika-poverki-razrabotka', '/marshrut/', 'verification-method', 2, 'Нужно обсудить разработку методики поверки и требования к прибору.'],
  ['mezhpoverochnyj-interval-si', '/marshrut/', 'verification-interval', 2, 'Нужно обсудить обоснование межповерочного интервала для разрабатываемого прибора.'],
  ['poverka-kalibrovka-raznica', '/uslugi/razrabotka-pribora/', 'measurement-device', 2, 'Нужно обсудить разработку измерительного прибора и требования к точности.']
];
function run(url, initial = '', hasForm = true) {
  let described = 'existing-description';
  let hint;
  const task = { value: initial, getAttribute: () => described,
    setAttribute: (k, v) => { assert.equal(k, 'aria-describedby'); described = v; },
    insertAdjacentElement: (where, el) => { assert.equal(where, 'afterend'); hint = el; }};
  const form = {querySelector: sel => {assert.equal(sel, 'textarea[name="task"]'); return task;}};
  const document = {querySelector: sel => {assert.equal(sel, '#contact form[data-lead]'); return hasForm ? form : null;},
    createElement: tag => {assert.equal(tag, 'p'); return {style: {}};}};
  vm.runInNewContext(script, {location: new URL('https://gmt-engineering.ru' + url), URLSearchParams, document});
  return {value: task.value, described, hint};
}
for (const [slug, routePath, code, count, text] of routes) {
  const href = routePath + '?request=' + code + '#contact';
  assert.equal(read('blog/' + slug + '/index.html').split('href="' + href + '"').length - 1, count, slug);
  assert(read(routePath.slice(1) + 'index.html').includes('/assets/inquiry-context.js?v=20261228metro'));
  const result = run(href);
  assert.equal(result.value, text);
  assert.equal(result.hint.id, 'inquiry-context-hint');
  assert.equal(result.described, 'existing-description inquiry-context-hint');
  for (const invalid of [href.replace(code, 'unknown'), href.replace(code, code + '&request=' + code), href.replace(code, 'constructor'), href.replace(code, '%3Cscript%3E'), href.replace('#contact', ''), href.replace(routePath, '/wrong-service/'), routePath + '#contact']) {
    const r = run(invalid);
    assert.equal(r.value, '', invalid);
    assert.equal(r.hint, undefined);
  }
  const existing = run(href, 'Моя задача');
  assert.equal(existing.value, 'Моя задача');
  assert.equal(existing.hint, undefined);
  assert.equal(run(href, '', false).value, '');
}
console.log('inquiry-context: 18 CTA, 8 fixed topics, invalid/duplicate codes, custom text preservation — OK');
