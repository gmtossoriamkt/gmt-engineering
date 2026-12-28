(() => {
  const form = document.querySelector('#estimate-form');
  const inquiry = document.querySelector('#contact form[data-lead]');
  const attachment = document.querySelector('#estimate-attachment');
  if (!form || !inquiry || !attachment) return;
  const attachmentText = attachment.querySelector('[data-estimate-text]');
  const attachmentStatus = attachment.querySelector('[data-estimate-status]');
  const updateAttachment = attachment.querySelector('[data-estimate-update]');
  const removeAttachment = attachment.querySelector('[data-estimate-remove]') || attachment.querySelector('button');
  let attachedSummary = '';
  const fields = form.elements;
  const names = ['Архитектура и ТЗ','Схема и плата','Прошивка','Приложение','Корпус','Испытания','Документация для серии'];
  const sets = [[1,2,4],[1,2],[1,2,3,4],[1,2,3],[]];
  const boxes = Array.from(form.querySelectorAll('[name="works"]'));
  const money = n => n.toLocaleString('ru-RU', {maximumFractionDigits:2}) + ' ₽';
  const summary = form.querySelector('output');
  function suggest(){
    const recommended = sets[fields.device.selectedIndex];
    boxes.forEach((b,i) => {
      b.checked = (i===0 && fields.stage.selectedIndex===0) ||
        (recommended.includes(i) && fields.stage.selectedIndex<2) ||
        i===5 || (i===6 && (fields.stage.selectedIndex===3 || fields.batch.valueAsNumber>1));
    });
  }
  function render(){
    const work = names.filter((_,i)=>boxes[i].checked);
    const amount = fields.batch.valueAsNumber;
    const hours = fields.hours.valueAsNumber, rate = fields.rate.valueAsNumber;
    const lines = [fields.device.value + ' · ' + fields.stage.value + (amount>0 && fields.batch.validity.valid ? ' · ' + amount + ' шт.' : '')];
    lines.push(work.length ? 'Работы — ' + work.join(', ') + '.' : 'Состав работ нужно уточнить.');
    if (fields.stage.selectedIndex===2) lines.push('Сначала сверим имеющиеся файлы и проверим прототип.');
    if (fields.stage.selectedIndex===3) lines.push('Сначала проверим комплект документации и причины изменений.');
    if (hours>0 && rate>0 && fields.hours.validity.valid && fields.rate.validity.valid) {
      const total = hours * rate;
      lines.push('По вашим данным — ' + hours + ' ч × ' + money(rate) + '/ч = ' + money(total) + '.');
      if(amount>1 && fields.batch.validity.valid) lines.push('Доля разработки на единицу — ' + money(total/amount) + '.');
    } else if (fields.rate.value || fields.hours.value) lines.push('Для расчёта нужны и часы, и ставка.');
    summary.textContent = lines.join('\n');
    reflectAttachment();
  }
  // Снимок остаётся приложенным до явного действия пользователя; устаревание не должно быть скрытым.
  function reflectAttachment(){
    if (!attachmentStatus || !updateAttachment) return; // old cached page markup
    const changed = Boolean(attachedSummary) && (attachedSummary !== summary.textContent || form.matches(':invalid'));
    const warning = changed ? 'Параметры калькулятора изменились. В заявке пока предыдущий расчёт. Обновите его или оставьте прежнюю версию.' : '';
    if (attachmentStatus.textContent !== warning) attachmentStatus.textContent = warning;
    updateAttachment.hidden = !changed;
  }
  form.addEventListener('input', e => {
    if (['device','stage'].includes(e.target.name)) suggest();
    if (e.target.name==='batch' && fields.batch.valueAsNumber>1) boxes[6].checked = true;
    render();
  });
  function attachCalculation(){
    render();
    const confirmation = inquiry.querySelector('.ok');
    if (confirmation.getClientRects().length) {
      confirmation.scrollIntoView({block:'center'});
      return;
    }
    attachedSummary = summary.textContent;
    attachmentText.textContent = attachedSummary;
    attachment.hidden = false;
    reflectAttachment();
    document.querySelector('#contact').scrollIntoView({block:'start'});
    attachment.querySelector('h3').focus({preventScroll:true});
  }
  form.addEventListener('submit', e => {
    e.preventDefault();
    attachCalculation();
  });
  if (updateAttachment) updateAttachment.addEventListener('click', () => {
    if (!form.reportValidity()) return;
    attachCalculation();
  });
  removeAttachment.addEventListener('click', () => {
    attachedSummary = '';
    attachmentText.textContent = '';
    attachment.hidden = true;
    reflectAttachment();
    inquiry.querySelector('#f-task').focus();
  });
  inquiry.addEventListener('formdata', event => {
    if (!attachedSummary) return;
    const notes = String(event.formData.get('task') || '').trim();
    const calculation = 'Расчёт пользователя\n' + attachedSummary;
    event.formData.set('task', notes ? notes + '\n\n' + calculation : calculation);
  });
  // Только фиксированный тип из явного перехода к калькулятору: не переносим произвольный query в заявку.
  const typeByCode = new Map([
    ['iot', 'IoT-устройство'],
    ['lab', 'Лабораторное оборудование'],
    ['controller', 'Контроллер']
  ]);
  const typeCodes = new URLSearchParams(location.search).getAll('device');
  if (location.hash === '#estimate' && typeCodes.length === 1 && typeByCode.has(typeCodes[0])) {
    fields.device.value = typeByCode.get(typeCodes[0]);
  }
  suggest();
  render();
  form.parentElement.hidden = false;
})();
