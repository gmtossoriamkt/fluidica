(() => {
  const form = document.querySelector('#flow-calculator form');
  if (!form) return;

  form.hidden = false;

  const diameter = form.elements.diameter;
  const flow = form.elements.flow;
  const unit = form.elements.unit;
  const result = form.querySelector('output');
  const unitsToMicrolitersPerMinute = { 'ul-min': 1, 'ul-hour': 1 / 60, 'ml-hour': 1000 / 60 };
  const format = new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 4 });
  const scientific = new Intl.NumberFormat('ru-RU', { notation: 'scientific', maximumSignificantDigits: 4 });

  function positiveNumber(input) {
    const value = input.value.trim().replace(',', '.');
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)) return NaN;
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : NaN;
  }

  function formatSpeed(value) {
    return (value < 0.0001 || value >= 1000000 ? scientific : format).format(value) + ' мм/мин';
  }

  form.addEventListener('input', () => {
    result.textContent = '';
    diameter.removeAttribute('aria-invalid');
    flow.removeAttribute('aria-invalid');
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const diameterMm = positiveNumber(diameter);
    const requestedFlow = positiveNumber(flow);
    const invalidField = Number.isNaN(diameterMm) ? diameter : Number.isNaN(requestedFlow) ? flow : null;

    if (invalidField) {
      invalidField.setAttribute('aria-invalid', 'true');
      result.textContent = invalidField === diameter
        ? 'Введите внутренний диаметр шприца больше нуля.'
        : 'Введите расход больше нуля.';
      invalidField.focus();
      return;
    }

    // 1 мкл = 1 мм³. Деление объёмного расхода на площадь даёт скорость поршня.
    const areaMm2 = Math.PI * (diameterMm / 2) ** 2;
    const speed = requestedFlow * unitsToMicrolitersPerMinute[unit.value] / areaMm2;
    result.textContent = Number.isFinite(speed) && speed > 0
      ? 'Скорость поршня ≈ ' + formatSpeed(speed)
      : 'Значения выходят за пределы расчёта. Проверьте диаметр и расход.';
  });
})();
