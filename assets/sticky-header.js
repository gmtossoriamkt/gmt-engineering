/* Закреплённая верхняя плашка (логотип, меню, телефон, кнопка) на всех страницах.
   Пока шапка на экране — всё как в вёрстке. Когда плашка уходит за верх экрана, она фиксируется
   вверху (класс .is-fixed), а на её месте остаётся заглушка той же высоты, чтобы контент не прыгал.
   Мобильное меню (.mnav) в закреплённом состоянии открывается под плашкой.
   Стили подключаются этим же скриптом — одинаково для главной и внутренних страниц.
   Здесь же — плавающая кнопка «Написать в MAX» на телефонах (≤720px). Она скрыта, пока
   показана плашка cookie, открыто мобильное меню или заполняется форма. */
(function () {
  'use strict';

  var css =
    'html{scroll-padding-top:88px}' +
    '.topbar-spacer{display:none}' +
    '.topbar.is-fixed{position:fixed;top:8px;left:16px;right:16px;z-index:150;padding:8px;background:rgba(16,43,63,.97);border-radius:44px;box-shadow:0 10px 30px rgba(11,33,51,.28);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:gmtSlide .22s ease-out}' +
    '.topbar.is-fixed .navpill,.topbar.is-fixed .contactpill{min-height:56px}' +
    '.topbar.is-fixed>.btn{min-height:56px;padding:0 26px;font-size:16px}' +
    '.shell.has-fixed .topbar-spacer{display:block}' +
    '.shell.has-fixed.open .mnav{position:fixed;left:16px;right:16px;top:calc(var(--sticky-h,72px) + 4px);z-index:149;margin:0;max-height:calc(100vh - var(--sticky-h,72px) - 20px);overflow:auto;box-shadow:0 10px 30px rgba(11,33,51,.28)}' +
    '@keyframes gmtSlide{from{transform:translateY(-110%)}to{transform:none}}' +
    '@media (max-width:720px){html{scroll-padding-top:72px}.topbar.is-fixed{top:6px;left:8px;right:8px;padding:6px;border-radius:34px}.shell.has-fixed.open .mnav{left:8px;right:8px}}' +
    '@media (prefers-reduced-motion:reduce){.topbar.is-fixed{animation:none}}' +
    /* простая шапка (политика конфиденциальности) */
    'body>header{position:sticky;top:0;z-index:100}' +
    /* шапка на средних экранах: плотнее отступы; если всё равно не помещается — меню сворачивается в кнопку */
    '@media (min-width:1181px) and (max-width:1600px){.navpill{gap:24px!important;padding:0 22px!important}.navpill ul{gap:18px!important;font-size:14.5px!important}.contactpill{gap:10px!important;padding:0 8px 0 18px!important}.contactpill .tel{font-size:15px!important}.topbar>.btn{padding:0 22px!important;font-size:16px!important}}' +
    '@media (min-width:1181px) and (max-width:1440px){.navpill{gap:16px!important;padding:0 18px!important}.navpill ul{gap:14px!important}.contactpill{padding:0 6px 0 14px!important}}' +
    '.shell.nav-compact .navpill ul{display:none!important}.shell.nav-compact .menu-btn{display:inline-flex!important}.shell.nav-compact .navpill{justify-content:space-between}' +
    /* плавающая кнопка MAX — только на телефонах */
    '.max-float{display:none}' +
    '@media (max-width:720px){.max-float{position:fixed;right:14px;bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:140;display:inline-flex;align-items:center;gap:8px;min-height:52px;padding:0 20px 0 16px;border-radius:999px;background:#00B3B3;color:#102B3F;font:600 15px/1 "Montserrat",system-ui,sans-serif;text-decoration:none;box-shadow:0 10px 24px rgba(11,33,51,.3)}' +
    '.max-float img{flex:0 0 auto;display:block;width:24px;height:24px}' +
    'body:has(#cookie-consent-banner) .max-float,body:has(.shell.open) .max-float,body:has(form :focus) .max-float{display:none}}';

  css += ".shell.open{overflow:visible;z-index:160}.shell .logo{color:#fff}.shell .mnav{display:none;position:absolute;top:var(--menu-top,80px);right:8px;left:auto;width:min(680px,calc(100% - 16px));max-height:min(70vh,calc(100dvh - var(--menu-bottom,80px) - 12px));overflow:auto;overscroll-behavior:contain;margin:0;padding:16px;background:#17364c;color:#fff;border:1px solid #31526a;border-radius:22px;box-shadow:0 14px 38px rgba(11,33,51,.3);z-index:151;text-align:left}.shell.open .mnav{display:block}.shell.has-fixed.open .mnav{position:fixed;top:calc(var(--sticky-h,72px) + 4px);right:16px;left:auto;width:min(680px,calc(100% - 32px));margin:0}.mnav-shortcuts{display:flex;flex-wrap:wrap;gap:8px;padding-bottom:12px;margin-bottom:12px;border-bottom:1px solid #31526a}.shell .mnav a{color:#e5edf3;text-decoration:none;white-space:normal;line-height:1.35}.shell .mnav a:hover,.shell .mnav a[aria-current]{color:#7fe0db}.mnav-shortcuts a{padding:9px 12px;border-radius:12px;background:#23475e;font-weight:600;font-size:14px}.mnav-groups{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:start}.mnav-group{border:1px solid #31526a;border-radius:14px;min-width:0;overflow:hidden}.mnav-label{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;min-height:44px;cursor:pointer;font-size:15px;font-weight:600;list-style:none;color:#fff}.mnav-label::-webkit-details-marker{display:none}.mnav-label::after{content:\"\";width:8px;height:8px;border-right:2px solid #7fe0db;border-bottom:2px solid #7fe0db;transform:rotate(45deg);margin-right:4px;flex:none}.mnav-group[open] .mnav-label::after{transform:rotate(225deg)}.shell .mnav-group ul{display:flex;flex-direction:column;gap:0;list-style:none;margin:0;padding:0 8px 8px;font-size:14px;font-weight:500}.mnav-group li a{display:block;padding:9px 8px;border-radius:8px}.mnav-group li a:hover{background:#23475e}.shell .mnav a:focus-visible,.mnav-label:focus-visible,.menu-btn:focus-visible{outline:2px solid #7fe0db;outline-offset:-2px}@media(max-width:720px){.shell .mnav{left:8px;right:8px;width:auto;padding:12px;border-radius:18px}.shell.has-fixed.open .mnav{left:8px;right:8px;width:auto}.mnav-groups{grid-template-columns:1fr;gap:6px}.mnav-shortcuts{gap:6px;padding-bottom:9px;margin-bottom:9px}.mnav-shortcuts a{padding:8px 10px}.mnav-label{padding:10px 12px}}";

  css += '.shell.open .menu-btn svg{display:none}.shell.open .menu-btn::before{content:"×";font:400 28px/1 system-ui,sans-serif}';

  // Планшеты: кнопка оценки проекта и контакты должны помещаться в шапку.
  // На телефонах оставляем исходную CTA рядом с доступным меню, даже при прокрутке.
  css += '@media(max-width:1023px){.topbar{gap:8px}.navpill{min-width:0;gap:8px;padding:0 14px}.navpill nav{display:none}.menu-btn{flex:0 0 44px}.contactpill{gap:8px;padding:0 8px 0 12px}.contactpill .tel{font-size:14px}.contactpill .ic{width:40px;height:40px;flex:0 0 40px}.topbar>.btn,.topbar.is-fixed>.btn{font-size:14px;padding:0 14px;min-height:56px}}' +
    '@media(max-width:900px){.navpill .logo span{display:none}}' +
    '@media(max-width:720px){.topbar{flex-wrap:nowrap}.navpill{padding:0 10px;min-height:56px;gap:6px}.navpill .logo{gap:8px}.topbar>.btn,.topbar.is-fixed>.btn{display:inline-flex;font-size:13px;padding:0 10px;min-height:56px}}';

  var style = document.createElement('style');
  style.id = 'sticky-header-style';
  style.textContent = css;
  document.head.appendChild(style);

  function addMaxButton() {
    if (document.querySelector('.max-float')) return;
    var a = document.createElement('a');
    a.className = 'max-float';
    a.href = 'https://max.ru/u/f9LHodD0cOLDvyS7TfGCuqMQTcuMpF-2LxGuF5nNyXHgZFoFnYUC0KjLnaQ';
    a.target = '_blank';
    a.rel = 'noopener';
    a.setAttribute('aria-label', 'Написать в MAX');
    a.innerHTML = '<img src="/assets/max.png" width="24" height="24" alt="">MAX';
    document.body.appendChild(a);
  }

  function init() {
    addMaxButton();
    var shell = document.querySelector('.shell');
    var bar = shell && shell.querySelector('.topbar');
    if (!bar) return;

    var spacer = document.createElement('div');
    spacer.className = 'topbar-spacer';
    spacer.setAttribute('aria-hidden', 'true');
    bar.parentNode.insertBefore(spacer, bar);

    var fixed = false;
    var naturalH = bar.offsetHeight;

    function setVar() {
      var h = fixed ? bar.getBoundingClientRect().bottom + 8 : 0;
      document.documentElement.style.setProperty('--sticky-h', Math.round(h) + 'px');
    }

    // Если пункты меню не помещаются в шапку — сворачиваем меню в кнопку «☰» (как на телефоне)
    function fit() {
      shell.classList.remove('nav-compact');
      if (window.innerWidth > 1180 && bar.scrollWidth > bar.clientWidth + 1) shell.classList.add('nav-compact');
    }

    function update() {
      // граница — низ плашки в обычном положении (по заглушке, если плашка уже закреплена)
      var ref = fixed ? spacer : bar;
      var bottom = ref.getBoundingClientRect().bottom;
      var shouldFix = bottom < 0;
      if (shouldFix !== fixed) {
        if (shouldFix) {
          naturalH = bar.offsetHeight;
          spacer.style.height = naturalH + 'px';
        }
        fixed = shouldFix;
        bar.classList.toggle('is-fixed', fixed);
        shell.classList.toggle('has-fixed', fixed);
        fit();
      }
      setVar();
    }

    var ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () { ticking = false; update(); });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () {
      fit();
      if (!fixed) naturalH = bar.offsetHeight;
      else spacer.style.height = naturalH + 'px';
      onScroll();
    });

    var menuButton = shell.querySelector('.menu-btn');
    var menu = shell.querySelector('.mnav');
    if (menuButton && menu) {
      menuButton.removeAttribute('onclick');
      function positionMenu() {
        shell.style.setProperty('--menu-top', (bar.offsetTop + bar.offsetHeight + 4) + 'px');
        shell.style.setProperty('--menu-bottom', Math.max(0, bar.getBoundingClientRect().bottom + 4) + 'px');
      }
      function setMenu(open, returnFocus) {
        shell.classList.toggle('open', open);
        menuButton.setAttribute('aria-expanded', String(open));
        menuButton.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
        if (open) {
          positionMenu();
          var first = menu.querySelector('a[href]');
          if (first) first.focus({ preventScroll: true });
        } else {
          Array.prototype.forEach.call(menu.querySelectorAll('details[open]'), function (d) { d.open = false; });
          if (returnFocus) menuButton.focus();
        }
      }
      menuButton.addEventListener('click', function () { setMenu(!shell.classList.contains('open'), false); });
      menu.addEventListener('click', function (e) {
        if (e.target.closest('a')) setMenu(false, false);
      });
      menu.addEventListener('click', function (e) {
        var label = e.target.closest('summary');
        if (!label || label.parentNode.open) return;
        Array.prototype.forEach.call(menu.querySelectorAll('details[open]'), function (d) { d.open = false; });
      });
      document.addEventListener('click', function (e) {
        if (shell.classList.contains('open') && !menu.contains(e.target) && !menuButton.contains(e.target)) setMenu(false, false);
      });
      document.addEventListener('focusin', function (e) {
        if (shell.classList.contains('open') && !menu.contains(e.target) && !menuButton.contains(e.target)) setMenu(false, false);
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && shell.classList.contains('open')) {
          e.preventDefault();
          setMenu(false, true);
        }
      });
      window.addEventListener('resize', function () {
        if (!shell.classList.contains('open')) return;
        if (getComputedStyle(menuButton).display === 'none') {
          var hadFocus = menu.contains(document.activeElement) || document.activeElement === menuButton;
          setMenu(false, false);
          var logo = bar.querySelector('.logo');
          if (hadFocus && logo) logo.focus({ preventScroll: true });
        } else positionMenu();
      });
      window.addEventListener('scroll', function () { if (shell.classList.contains('open')) positionMenu(); }, { passive: true });
    }

    fit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    update();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
