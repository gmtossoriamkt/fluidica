(() => {
  const units = { 'ul-min': [1, 'мкл/мин'], 'ul-hour': [1 / 60, 'мкл/ч'], 'ml-hour': [1000 / 60, 'мл/ч'] };
  const fragmentPrefix = '#request?pump=';
  const format = new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 4 });
  const scientific = new Intl.NumberFormat('ru-RU', { notation: 'scientific', maximumSignificantDigits: 4 });

  function positiveNumber(value) {
    const normalized = value.trim().replace(',', '.');
    if (normalized.length > 24 || !/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(normalized)) return NaN;
    const number = Number(normalized);
    return Number.isFinite(number) && number > 0 ? number : NaN;
  }

  function speedFor(diameterMm, requestedFlow, unit) {
    // 1 мкл = 1 мм³. Деление объёмного расхода на площадь даёт скорость поршня.
    const areaMm2 = Math.PI * (diameterMm / 2) ** 2;
    return Object.prototype.hasOwnProperty.call(units, unit) ? requestedFlow * units[unit][0] / areaMm2 : NaN;
  }

  function formatSpeed(value) {
    return (value < 0.0001 || value >= 1000000 ? scientific : format).format(value) + ' мм/мин';
  }

  function importCalculation() {
    const hash = window.location.hash;
    if (!hash.startsWith(fragmentPrefix)) return;
    const task = document.getElementById('rf-task');
    const request = document.getElementById('request');
    if (!task || !request) return;
    const params = new URLSearchParams(hash.length <= 128 ? hash.slice('#request?'.length) : '');
    const rawDiameter = params.get('d') || '';
    const rawFlow = params.get('f') || '';
    const unit = params.get('u') || '';
    const speed = speedFor(positiveNumber(rawDiameter), positiveNumber(rawFlow), unit);
    if (params.get('pump') === 'syringe' && Number.isFinite(speed) && speed > 0) {
      const text = [
        'Изделие: Шприцевые насосы',
        'Исходные данные калькулятора (уточните перед заказом):',
        'Внутренний диаметр цилиндра шприца: ' + rawDiameter.trim().replace('.', ',') + ' мм',
        'Требуемый расход: ' + rawFlow.trim().replace('.', ',') + ' ' + units[unit][1],
        'Расчётная скорость поршня: ' + formatSpeed(speed)
      ].join('\n');
      const current = task.value;
      const next = current.trim() ? current + '\n\n' + text : text;
      if (next.length <= task.maxLength && !current.includes(text)) task.value = next;
    }
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search + '#request');
    request.scrollIntoView();
  }

  const form = document.querySelector('#flow-calculator form');
  if (!form) {
    importCalculation();
    return;
  }

  form.hidden = false;
  const diameter = form.elements.diameter;
  const flow = form.elements.flow;
  const unit = form.elements.unit;
  const result = form.querySelector('output');
  const transfer = form.querySelector('[data-flow-request]');

  function resetTransfer() {
    if (transfer) {
      transfer.hidden = true;
      transfer.removeAttribute('href');
    }
  }

  form.addEventListener('input', () => {
    resetTransfer();
    result.textContent = '';
    diameter.removeAttribute('aria-invalid');
    flow.removeAttribute('aria-invalid');
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    resetTransfer();
    const diameterMm = positiveNumber(diameter.value);
    const requestedFlow = positiveNumber(flow.value);
    const invalidField = Number.isNaN(diameterMm) ? diameter : Number.isNaN(requestedFlow) ? flow : null;

    if (invalidField) {
      invalidField.setAttribute('aria-invalid', 'true');
      result.textContent = invalidField === diameter
        ? 'Введите внутренний диаметр шприца больше нуля.'
        : 'Введите расход больше нуля.';
      invalidField.focus();
      return;
    }

    const speed = speedFor(diameterMm, requestedFlow, unit.value);
    if (!Number.isFinite(speed) || speed <= 0) {
      result.textContent = 'Значения выходят за пределы расчёта. Проверьте диаметр и расход.';
      return;
    }
    result.textContent = 'Скорость поршня ≈ ' + formatSpeed(speed);
    if (transfer) {
      const params = new URLSearchParams({ d: diameter.value.trim(), f: flow.value.trim(), u: unit.value });
      transfer.href = '/' + fragmentPrefix + 'syringe&' + params.toString();
      transfer.hidden = false;
    }
  });
})();
