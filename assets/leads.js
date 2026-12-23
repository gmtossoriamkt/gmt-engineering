/* Отправка заявок с форм сайта на функцию Яндекс Облака (JSON).
   Адрес функции берётся из action формы (form[data-lead]). Успех показывается только при ответе {"ok":true}.
   На коды ошибок функции пользователь видит понятный текст; кнопка на время отправки блокируется. */
(function () {
  'use strict';
  var COUNTER = 113710867;
  // Public widget key. The matching secret belongs only in the inquiry handler.
  var SMARTCAPTCHA_SITEKEY = 'ysc1_rAzqR4cTnaGJ8DQRrbMtXnDZbRwWkQJbGZAVrBh0ba59ad9b';
  var MAIL = 'info@gmt-engineering.ru';
  var GENERIC = 'Не удалось отправить заявку. Позвоните нам: +7 985 316-91-04 или напишите на ' + MAIL;
  var MESSAGES = {
    invalid_form: 'Проверьте заполнение формы и попробуйте ещё раз.',
    captcha_invalid: 'Проверка не пройдена. Нажмите кнопку ещё раз или напишите на ' + MAIL,
    captcha_required: 'Нужно подтвердить отправку. Нажмите кнопку ещё раз или напишите на ' + MAIL,
    captcha_failed: 'Не удалось подтвердить отправку. Нажмите кнопку ещё раз или напишите на ' + MAIL,
    captcha_unavailable: 'Проверка временно недоступна. Попробуйте ещё раз или напишите на ' + MAIL,
    no_consent_pd: 'Нужно согласие на обработку персональных данных',
    no_contact: 'Проверьте контактные данные. Если отправка не проходит, выберите звонок и укажите телефон.',
    bad_phone: 'Проверьте номер телефона',
    bad_email: 'Проверьте адрес почты',
    too_large: 'Слишком длинное описание задачи — сократите его или пришлите на ' + MAIL,
    rate_limited: 'Слишком много попыток. Попробуйте позже или позвоните: +7 985 316-91-04'
  };

  function goal(name) {
    try {
      // Другой открытый таб мог отозвать согласие, пока здесь счётчик ещё доступен.
      var consent = JSON.parse(localStorage.getItem('cookieConsent'));
      if (consent && consent.v === 'granted' && typeof window.ym === 'function') window.ym(COUNTER, 'reachGoal', name);
    } catch (e) { /* при недоступном хранилище не отправляем цель */ }
  }

  function fields(form) {
    var o = {};
    new FormData(form).forEach(function (v, k) { if (typeof v === 'string') o[k] = v; });
    o.page = location.origin + location.pathname;
    return o;
  }

  function showError(form, text) {
    var el = form.querySelector('.form-error');
    if (!el) {
      el = document.createElement('p');
      el.className = 'form-error';
      el.setAttribute('role', 'alert');
      el.style.cssText = 'color:#B3261E;font-size:14px;margin:0;line-height:1.4';
      var btn = form.querySelector('button[type=submit]');
      form.insertBefore(el, btn);
    }
    el.textContent = text;
  }

  function bindContact(form) {
    var phoneWrap = form.querySelector('[data-lead-phone]');
    var emailWrap = form.querySelector('[data-lead-email]');
    if (!phoneWrap || !emailWrap) return;
    var phone = phoneWrap.querySelector('input');
    var email = emailWrap.querySelector('input');
    function update() {
      var selected = form.querySelector('input[name="contact_way"]:checked');
      var byEmail = selected && selected.value === 'Почта';
      phoneWrap.style.display = byEmail ? 'none' : '';
      emailWrap.style.display = byEmail ? '' : 'none';
      phone.disabled = !!byEmail;
      phone.required = !byEmail;
      email.disabled = !byEmail;
      email.required = !!byEmail;
    }
    form.addEventListener('change', function (e) {
      if (e.target.name === 'contact_way') update();
    });
    update();
  }

  function bindClicks() {
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      var href = a.getAttribute('href') || '';
      if (/^tel:/i.test(href)) goal('phone_click');
      else if (/^mailto:/i.test(href)) goal('email_click');
      else if (a.hostname === 'max.ru' || a.hostname.endsWith('.max.ru')) goal('max_click');
      else if (a.hostname === location.hostname && (a.pathname === '/kontakty/' || a.pathname === '/kontakty')) goal('contacts_click');
    });
  }

  var captchaLoader;
  function captchaApi() {
    if (window.smartCaptcha) return Promise.resolve(window.smartCaptcha);
    if (!captchaLoader) {
      captchaLoader = new Promise(function (resolve, reject) {
        var script = document.createElement('script');
        var timer = setTimeout(fail, 12000);
        function cleanup() {
          clearTimeout(timer);
          delete window.gmtLeadCaptchaReady;
        }
        function fail() {
          cleanup();
          script.remove();
          reject(new Error('captcha load'));
        }
        window.gmtLeadCaptchaReady = function () {
          if (!window.smartCaptcha) { fail(); return; }
          cleanup();
          resolve(window.smartCaptcha);
        };
        script.src = 'https://smartcaptcha.cloud.yandex.ru/captcha.js?render=onload&onload=gmtLeadCaptchaReady';
        script.async = true;
        script.onerror = fail;
        document.head.appendChild(script);
      }).catch(function (err) { captchaLoader = null; throw err; });
    }
    return captchaLoader;
  }

  // Each manual attempt has a fresh widget/token; validation tokens are single-use.
  function captchaToken(form, sitekey) {
    return captchaApi().then(function (api) {
      return new Promise(function (resolve, reject) {
        var container = document.createElement('div');
        var id;
        var done = false;
        var timer = setTimeout(fail, 120000);
        function finish(token) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          try { if (id !== undefined) api.destroy(id); } catch (_) { /* remove container below */ }
          container.remove();
          if (typeof token === 'string' && token) resolve(token);
          else reject(new Error('captcha incomplete'));
        }
        function fail() { finish(); }
        // Outside the form so the widget cannot add a second token to FormData.
        form.parentNode.appendChild(container);
        try {
          id = api.render(container, { sitekey: sitekey, invisible: true, hl: 'ru', callback: finish });
          api.subscribe(id, 'network-error', fail);
          api.subscribe(id, 'token-expired', fail);
          // The vendor's success callback and challenge close can occur together.
          api.subscribe(id, 'challenge-hidden', function () { setTimeout(fail, 0); });
          api.execute(id);
        } catch (_) { fail(); }
      });
    });
  }

  function bind(form) {
    bindContact(form);
    var sitekey = SMARTCAPTCHA_SITEKEY;
    if (sitekey) {
      var notice = document.createElement('p');
      notice.className = 'captcha-notice';
      notice.textContent = 'Для проверки отправки используется Yandex SmartCaptcha.';
      form.insertBefore(notice, form.querySelector('button[type=submit]'));
    }
    form.addEventListener('submit', function (e) {
      if (!window.fetch || !window.FormData) {
        if (sitekey) {
          e.preventDefault();
          showError(form, MESSAGES.captcha_unavailable);
        }
        return;
      }
      e.preventDefault();
      if (form.dataset.sending === '1') return;
      form.dataset.sending = '1';
      var btn = form.querySelector('button[type=submit]');
      var label = btn.textContent;
      btn.disabled = true; btn.textContent = 'Отправляем…';
      var err = form.querySelector('.form-error'); if (err) err.textContent = '';

      var check = sitekey ? captchaToken(form, sitekey) : Promise.resolve(null);
      check.then(function (token) {
        if (sitekey && !form.reportValidity()) return { ok: false, code: 'invalid_form' };
        var data = fields(form);
        if (token) data['smart-token'] = token;
        return fetch(form.action, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify(data)
        }).then(function (r) {
          return r.json().catch(function () { return null; }).then(function (j) {
            return { ok: r.ok && !!j && j.ok === true, code: j && j.error };
          });
        }).catch(function () { return { ok: false, code: 'network' }; });
      }, function () { return { ok: false, code: 'captcha_unavailable' }; }).then(function (res) {
        if (res.ok) {
          Array.prototype.forEach.call(form.children, function (el) {
            if (!el.classList.contains('ok') && el.type !== 'hidden') el.style.display = 'none';
          });
          form.querySelector('.ok').style.display = 'block';
          goal('lead');
          return;
        }
        showError(form, MESSAGES[res.code] || GENERIC);
        form.dataset.sending = '0';
        btn.disabled = false; btn.textContent = label;
      });
    });
  }

  function init() { bindClicks(); Array.prototype.forEach.call(document.querySelectorAll('form[data-lead]'), bind); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
