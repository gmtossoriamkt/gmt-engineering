/* A chosen commercial CTA can prefill the existing, editable task field.
   Only fixed local request codes and their matching service URLs are accepted. */
(function () {
  'use strict';
  var available = {
    'ekb-audit': {
      path: '/uslugi/skhemotekhnika/',
      topic: 'Нужен аудит ЭКБ и подбор вариантов замены импортных компонентов.'
    },
    'software-audit': {
      path: '/uslugi/prikladnoe-po/',
      topic: 'Нужен аудит программного обеспечения прибора.'
    },
    'firmware': {
      path: '/uslugi/proshivki/',
      topic: 'Нужно оценить разработку или доработку прошивки прибора.'
    },
    'measurement-firmware': {
      path: '/uslugi/proshivki/',
      topic: 'Нужно обсудить встроенное ПО средства измерений.'
    },
    'new-device': {
      path: '/uslugi/razrabotka-pribora/',
      topic: 'Нужно оценить разработку нового прибора под ключ.'
    },
    'verification-method': {
      path: '/marshrut/',
      topic: 'Нужно обсудить разработку методики поверки и требования к прибору.'
    },
    'verification-interval': {
      path: '/marshrut/',
      topic: 'Нужно обсудить обоснование межповерочного интервала для разрабатываемого прибора.'
    },
    'measurement-device': {
      path: '/uslugi/razrabotka-pribora/',
      topic: 'Нужно обсудить разработку измерительного прибора и требования к точности.'
    }
  };
  var values = new URLSearchParams(location.search).getAll('request');
  if (values.length !== 1 || location.hash !== '#contact' ||
      !Object.prototype.hasOwnProperty.call(available, values[0])) return;
  var choice = available[values[0]];
  if (location.pathname !== choice.path) return;
  var form = document.querySelector('#contact form[data-lead]');
  var task = form && form.querySelector('textarea[name="task"]');
  if (!task || task.value.trim()) return;
  task.value = choice.topic;
  var hint = document.createElement('p');
  hint.id = 'inquiry-context-hint';
  hint.style.cssText = 'font-size:13px;line-height:1.45;color:#4b5868;margin:6px 0 0';
  hint.textContent = 'Тема из выбранной ссылки уже указана. Уточните задачу или замените текст целиком.';
  task.insertAdjacentElement('afterend', hint);
  task.setAttribute('aria-describedby', [task.getAttribute('aria-describedby'), hint.id].filter(Boolean).join(' '));
}());
