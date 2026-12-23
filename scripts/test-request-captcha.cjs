const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../request-form.js'), 'utf8');
const tick = () => new Promise((resolve) => setImmediate(resolve));

function setup({ key = '', apiPresent = true, response = true, reply = null } = {}) {
  const no = () => {};
  const elements = {
    name: { value: 'Тест', focus: no },
    contact: { value: 'test@example.invalid', focus: no },
    task: { value: 'Тестовое описание' },
    website: { value: '' },
  };
  const status = { querySelector: () => null, appendChild: no };
  const submit = {};
  const consent = { checked: true, addEventListener: no };
  const selectors = { '#rf-consent': consent, '#form-submit-button': submit, '.rf-status': status };
  const listeners = {};
  const form = {
    parentNode: {}, elements, getAttribute: () => key, querySelector: (s) => selectors[s],
    insertBefore: no, addEventListener: (s, handler) => { listeners[s] = handler; },
  };
  const location = new URL('https://fluidica.invalid/#request');
  const payloads = [], goals = [], scripts = [], widgets = [];
  const timers = new Map();
  let timerCount = 0;
  const api = {
    render(container, options) {
      assert.equal(options.sitekey, key);
      assert.equal(options.invisible, true);
      const id = widgets.length;
      widgets.push({ callback: options.callback, events: {}, destroyed: false });
      return id;
    },
    subscribe: (id, event, fn) => { widgets[id].events[event] = fn; },
    execute: (id) => { widgets[id].executed = true; },
    destroy: (id) => { widgets[id].destroyed = true; },
  };
  const x = {
    window: { location, smartCaptcha: apiPresent ? api : undefined }, location, URLSearchParams, Date,
    document: {
      getElementById: () => form, createElement: () => ({ appendChild: no, remove: no }),
      createTextNode: () => ({}), head: { appendChild: (el) => scripts.push(el) },
      dispatchEvent: (event) => goals.push(event.detail),
    },
    CustomEvent: class { constructor(type, options) { this.detail = options.detail; } },
    setTimeout(fn, ms) { const id = ++timerCount; timers.set(id, { fn, ms }); return id; },
    clearTimeout: (id) => timers.delete(id),
    fetch(_, init) {
      const p = JSON.parse(init.body); payloads.push(p);
      const r = reply ? reply(p, payloads.length) : { httpOk: true, json: { ok: response } };
      return Promise.resolve({ ok: r.httpOk, json: () => Promise.resolve(r.json) });
    },
  };
  vm.runInNewContext(source, x);
  return { click: () => listeners.submit({ preventDefault: no }), elements, consent, scripts, widgets, payloads, goals, submit, status, timers, x, api };
}

test('unconfigured form keeps old payload and makes no CAPTCHA request', async () => {
  const h = setup({apiPresent: false});
  h.click();
  await tick();
  assert.equal(h.scripts.length, 0);
  assert.equal(h.payloads.length, 1);
  assert.equal('smart-token' in h.payloads[0], false);
  assert.deepEqual(h.goals, ['form_submit']);
});

test('configured form waits for token, uses current input and ignores duplicate callbacks', async () => {
  const h = setup({key: 'mock-sitekey'});
  h.click(); h.click();
  await tick();
  assert.equal(h.widgets.length, 1);
  assert.equal(h.widgets[0].executed, true);
  assert.equal(h.payloads.length, 0);
  assert.equal(h.submit.disabled, true);
  h.elements.task.value = 'Исправлено';
  h.widgets[0].callback('mock-token-1');
  h.widgets[0].callback('ignored');
  await tick();
  assert.equal(h.payloads.length, 1);
  assert.equal(h.payloads[0]['smart-token'], 'mock-token-1');
  assert.equal(h.payloads[0].task, 'Исправлено');
  assert.equal(h.widgets[0].destroyed, true);
  assert.deepEqual(h.goals, ['form_submit']);
});

test('backend refusal never counts success; retry obtains a fresh token', async () => {
  const h = setup({key: 'mock-sitekey', response: 'false'});
  h.click(); await tick(); h.widgets[0].callback('one'); await tick();
  assert.equal(h.submit.disabled, false);
  assert.deepEqual(h.goals, []);
  h.click(); await tick();
  h.widgets[0].callback('stale');
  h.widgets[1].callback('two');
  await tick();
  assert.deepEqual(h.payloads.map((p) => p['smart-token']), ['one', 'two']);
  assert.deepEqual(h.goals, []);
  assert.equal(h.elements.task.value, 'Тестовое описание');
});

test('network-error and script error release UI without posting or changing values', async () => {
  const h = setup({key: 'mock-sitekey', apiPresent: false});
  h.click();
  h.scripts[0].onerror();
  await tick();
  assert.equal(h.submit.disabled, false);
  assert.match(h.status.textContent, /Попробуйте отправить ещё раз/);
  assert.deepEqual(h.payloads, []);
  h.click();
  assert.equal(h.scripts.length, 2);
  h.x.window.smartCaptcha = h.api;
  h.x.window.fluidicaSmartCaptchaReady();
  await tick();
  h.widgets[0].events['network-error']();
  await tick();
  assert.equal(h.submit.disabled, false);
  assert.equal(h.elements.task.value, 'Тестовое описание');
  assert.deepEqual(h.payloads, []);
  assert.deepEqual(h.goals, []);
});

test('challenge timeout and consent withdrawal each prevent posting', async () => {
  const h = setup({key: 'mock-sitekey'});
  h.click(); await tick();
  [...h.timers.values()].find((x) => x.ms === 120000).fn();
  await tick();
  assert.match(h.status.textContent, /Попробуйте отправить ещё раз/);
  assert.equal(h.submit.disabled, false);
  h.click(); await tick();
  h.consent.checked = false;
  h.widgets[1].callback('token');
  await tick();
  assert.deepEqual(h.payloads, []);
  assert.equal(h.submit.disabled, true);
  assert.match(h.status.textContent, /согласие/);
});

test('the published draft entrypoint supplies a public key and fresh client asset', async () => {
  const index = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const match = index.match(/<form\b[^>]*id="request-form"[^>]*data-smartcaptcha-sitekey="([^"]+)"[^>]*>/);
  assert.match(match?.[1] || '', /^ysc1_[A-Za-z0-9]+$/);
  assert.match(index, /src="\/request-form\.js\?v=4"/);
  const h = setup({key: match[1]});
  h.click();
  await tick();
  assert.equal(h.widgets[0].executed, true);
  assert.equal(h.payloads.length, 0);
  h.widgets[0].callback('mock-token-from-configured-form');
  await tick();
  assert.equal(h.payloads[0]['smart-token'], 'mock-token-from-configured-form');
});


test('each server CAPTCHA error has an exact safe message and retries with fresh token and retained fields', async () => {
  const cases = [
    ['captcha_invalid', /не принята/],
    ['captcha_required', /требуется проверка/],
    ['captcha_unavailable', /временно недоступна/]
  ];
  for (const [code, message] of cases) {
    const h = setup({key: 'mock-sitekey', reply: (p, n) => {
      assert.equal('smartCaptchaToken' in p, false);
      assert.equal(p['smart-token'], 'token-' + n);
      return n === 1 ? {httpOk: false, json: {ok: false, error: code, message: 'must not show raw provider text'}} :
        {httpOk: true, json: {ok: true}};
    }});
    const original = Object.fromEntries(Object.entries(h.elements).map(([k, e]) => [k, e.value]));
    h.click(); await tick();
    h.widgets[0].callback('token-1'); await tick();
    assert.match(h.status.textContent, message);
    assert.match(h.status.textContent, /Данные остались в форме/);
    assert.doesNotMatch(h.status.textContent, /raw provider text/);
    assert.equal(h.submit.disabled, false);
    assert.deepEqual(h.goals, []);
    assert.deepEqual(Object.fromEntries(Object.entries(h.elements).map(([k, e]) => [k, e.value])), original);
    h.click(); await tick();
    h.widgets[0].callback('stale');
    h.widgets[1].callback('token-2'); await tick();
    assert.equal(h.payloads.length, 2);
    assert.equal(h.payloads[1].contact, original.contact);
    assert.equal(h.payloads[1].task, original.task);
    assert.deepEqual(h.goals, ['form_submit']);
  }
});

test('unknown/null server error is generic; do not count success or lose form', async () => {
  for (const json of [null, {ok: false, error: 'constructor'}, {ok: true}]) {
    const h = setup({key: 'mock-sitekey', reply: () => ({httpOk: false, json})});
    h.click(); await tick(); h.widgets[0].callback('token'); await tick();
    assert.match(h.status.textContent, /Не удалось подтвердить отправку/);
    assert.equal(h.elements.task.value, 'Тестовое описание');
    assert.equal(h.submit.disabled, false);
    assert.deepEqual(h.goals, []);
  }
});
