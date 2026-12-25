// Regression check: query values never become task text, and manual text wins.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const script = read('assets/inquiry-context.js');
const routes = [
  ['zamena-ekb-lokalizaciya', 'skhemotekhnika', 'ekb-audit', 2, 'Нужен аудит ЭКБ и подбор вариантов замены импортных компонентов.'],
  ['reestr-rossiyskogo-po-pribora', 'prikladnoe-po', 'software-audit', 2, 'Нужен аудит программного обеспечения прибора.'],
  ['razrabotka-proshivki', 'proshivki', 'firmware', 2, 'Нужно оценить разработку или доработку прошивки прибора.'],
  ['vstroennoe-po-sredstv-izmereniy', 'proshivki', 'measurement-firmware', 2, 'Нужно обсудить встроенное ПО средства измерений.'],
  ['razrabotka-pribora-pod-klyuch', 'razrabotka-pribora', 'new-device', 1, 'Нужно оценить разработку нового прибора под ключ.']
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
for (const [slug, service, code, count, text] of routes) {
  const href = '/uslugi/' + service + '/?request=' + code + '#contact';
  assert.equal(read('blog/' + slug + '/index.html').split('href="' + href + '"').length - 1, count, slug);
  assert(read('uslugi/' + service + '/index.html').includes('/assets/inquiry-context.js?v=20261225'));
  const result = run(href);
  assert.equal(result.value, text);
  assert.equal(result.hint.id, 'inquiry-context-hint');
  assert.equal(result.described, 'existing-description inquiry-context-hint');
  for (const invalid of [href.replace(code, 'unknown'), href.replace(code, code + '&request=' + code), href.replace(code, 'constructor'), href.replace(code, '%3Cscript%3E'), href.replace('#contact', ''), href.replace(service, 'wrong-service'), '/uslugi/' + service + '/#contact']) {
    const r = run(invalid);
    assert.equal(r.value, '', invalid);
    assert.equal(r.hint, undefined);
  }
  const existing = run(href, 'Моя задача');
  assert.equal(existing.value, 'Моя задача');
  assert.equal(existing.hint, undefined);
  assert.equal(run(href, '', false).value, '');
}
console.log('inquiry-context: 9 CTA, 5 fixed topics, invalid/duplicate codes, custom text preservation — OK');
