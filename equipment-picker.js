(function () {
  'use strict';

  var task = document.getElementById('rf-task');
  if (task) {
    var product = new URLSearchParams(window.location.search).get('product');
    if (product && !task.value) task.value = 'Изделие: ' + product.slice(0, 160);
  }

  var category = document.getElementById('picker-category');
  if (!category) return;

  var categories = {"pumps":["Насосы","/devices/"],"microscopes":["Микроскопы","/microscopes/"],"stations":["Микрофлюидные станции","/stations/"],"kits":["Наборы","/kits/"],"consumables":["Расходные материалы","/consumables/"],"chips":["Чипы","/chips/"]};
  var flow = document.getElementById('picker-flow');
  var channels = document.getElementById('picker-channels');
  var details = document.getElementById('picker-details');
  var button = document.getElementById('picker-request');
  var catalog = document.getElementById('picker-catalog');
  var status = document.getElementById('picker-status');

  function update() {
    var selected = categories[category.value];
    var flowNeeded = category.value === 'pumps' || category.value === 'stations';
    flow.closest('label').hidden = !flowNeeded;
    channels.closest('label').hidden = !flowNeeded;
    button.disabled = !selected;
    catalog.href = selected ? selected[1] : '#catalog';
    catalog.textContent = selected ? 'Открыть раздел каталога' : 'Смотреть каталог';
    status.textContent = 'Описание можно уточнить перед отправкой заявки.';
  }

  category.addEventListener('change', update);
  button.addEventListener('click', function () {
    var selected = categories[category.value];
    if (!selected || !task) return;
    var parts = ['Направление: ' + selected[0]];
    if (category.value === 'pumps' || category.value === 'stations') {
      if (flow.value.trim()) parts.push('Расход: ' + flow.value.trim());
      if (channels.value) parts.push('Число каналов: ' + channels.value);
    }
    if (details.value.trim()) parts.push('Задача: ' + details.value.trim());
    var text = parts.join('\n');
    var previous = task.value.trim();
    if (previous && previous.indexOf(text) !== -1) text = previous;
    else if (previous) text = previous + '\n\n' + text;
    if (text.length > task.maxLength) {
      status.textContent = 'В форме уже слишком длинное описание. Сократите его перед переносом.';
      return;
    }
    task.value = text;
    document.getElementById('request').scrollIntoView({behavior:'smooth'});
    task.focus({preventScroll:true});
  });
  update();
})();
