(() => {
  const form = document.querySelector('#estimate-form');
  const task = document.querySelector('#f-task');
  if (!form || !task) return;
  const fields = form.elements;
  const names = ['Архитектура и ТЗ','Схема и плата','Прошивка','Приложение','Корпус','Испытания','Документация для серии'];
  const sets = [[1,2,4],[1,2],[1,2,3,4],[1,2,3],[]];
  const boxes = Array.from(form.querySelectorAll('[name="works"]'));
  const money = n => n.toLocaleString('ru-RU', {maximumFractionDigits:2}) + ' ₽';
  const summary = form.querySelector('output');
  let previous = '';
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
  }
  form.addEventListener('input', e => {
    if (['device','stage'].includes(e.target.name)) suggest();
    if (e.target.name==='batch' && fields.batch.valueAsNumber>1) boxes[6].checked = true;
    render();
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    render();
    let notes = task.value;
    if (previous && notes.startsWith(previous)) notes = notes.slice(previous.length).trimStart();
    previous = summary.textContent;
    task.value = previous + '\n\n' + notes;
    task.dispatchEvent(new Event('input',{bubbles:true}));
    document.querySelector('#contact').scrollIntoView({block:'start'});
    document.querySelector('#f-name').focus({preventScroll:true});
  });
  suggest();
  render();
  form.parentElement.hidden = false;
})();
