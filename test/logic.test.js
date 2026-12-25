import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { CURRENCIES, search } from '../js/currencies.js';
import { formatAmount, formatDay, formatRate, formatResult, parseAmount, pressKey } from '../js/format.js';
import { addHistory, sanitize, state, update } from '../js/state.js';
import { checkOnWake, freshness, parseCurrencyApi, rate, rates, refresh, refreshIfDue } from '../js/rates.js';

const plain = (s) => s.replace(/\s/g, ' ');
const type = (keys, raw = '0', fresh = false) =>
  keys.reduce((r, k, i) => pressKey(r, k, fresh && i === 0), raw);

test('ввод суммы', () => {
  assert.equal(type([...'0012']), '12');
  assert.equal(type([...'1.5.5']), '1.55');
  assert.equal(type(['.', '5']), '0.5');
  assert.equal(type([...'1234567890123456']), '123456789012');
  assert.equal(type([...'1.123456']), '1.1234');
  assert.equal(type(['back'], '5'), '0');
  assert.equal(type(['back'], '1.'), '1');
  assert.equal(type(['clear'], '123'), '0');
  assert.equal(type(['7', '5'], '100', true), '75');
  assert.equal(type(['back'], '100', true), '10');
});

test('вставка суммы', () => {
  assert.equal(parseAmount('1 234,56 ₽'), '1234.56');
  assert.equal(parseAmount('$1,234.56'), '1234.56');
  assert.equal(parseAmount('1.234.567'), '1234567');
  assert.equal(parseAmount('1.234,56'), '1234.56');
  assert.equal(parseAmount('1,234'), '1234');
  assert.equal(parseAmount('0,125'), '0.125');
  assert.equal(parseAmount(',5'), '0.5');
  assert.equal(parseAmount('привет'), null);
  assert.equal(parseAmount('да, конечно.'), null);
  assert.equal(parseAmount('Итого 250.'), '250');
});

test('отображение чисел', () => {
  assert.equal(plain(formatAmount('1234567.5')), '1 234 567,5');
  assert.equal(formatAmount('0.'), '0,');
  assert.equal(plain(formatResult(5161.5627, 'TRY')), '5 161,56');
  assert.equal(plain(formatResult(16193.4861, 'JPY')), '16 193');
  assert.equal(formatResult(3.14, 'JPY'), '3,14');
  assert.equal(formatResult(0.000083005, 'USD'), '0,00008301');
  assert.equal(formatResult(0, 'USD'), '0');
  assert.equal(formatRate(51.615627), '51,6156');
  assert.equal(formatRate(0.019374), '0,01937');
});

test('дни истории', () => {
  const now = new Date(2026, 0, 1, 0, 30).getTime();
  assert.equal(formatDay(now, now), 'Сегодня');
  assert.equal(formatDay(now - 3600e3, now), 'Вчера');
  assert.match(formatDay(now - 5 * 86400e3, now), /27 декабря 2025/);
});

test('поиск валют', () => {
  assert.equal(search('usd')[0].code, 'USD');
  assert.equal(search('ЛИРА')[0].code, 'TRY');
  assert.deepEqual(search('тенге').map((c) => c.code), ['KZT']);
  assert.equal(search('  ').length, CURRENCIES.length);
  assert.equal(search('zzz').length, 0);
});

test('повреждённое хранилище не ломает запуск', () => {
  const s = sanitize({ from: 'XXX', to: 'EUR', amount: '<b>', favorites: ['EUR', 'EUR', 'NOPE'], history: [{}, null, { from: 'USD', to: 'EUR', amount: 5, result: null, at: 1 }] });
  assert.deepEqual([s.from, s.to, s.amount, s.favorites, s.history], ['USD', 'EUR', '100', ['EUR'], []]);
  assert.deepEqual(sanitize(null).favorites, ['USD', 'EUR', 'TRY', 'KZT', 'RUB']);
  assert.deepEqual(sanitize({ favorites: [] }).favorites, []);
});

test('история: без повторов подряд и не длиннее 100', () => {
  update({ history: [] });
  const entry = (amount) => ({ from: 'USD', to: 'TRY', amount: String(amount), result: 1, at: 1 });
  addHistory(entry(1));
  addHistory(entry(1));
  assert.equal(state.history.length, 1);
  for (let i = 2; i < 200; i++) addHistory(entry(i));
  assert.equal(state.history.length, 100);
  assert.equal(state.history[0].amount, '199');
});

const erApi = (updated = Date.now()) => ({
  rates: { USD: 1, EUR: 0.5, TRY: 50, BAD: 'x', ZERO: 0 },
  time_last_update_unix: Math.floor(updated / 1000),
});
const respond = (body, status = 200) => async () => new Response(JSON.stringify(body), { status });
const down = async () => { throw new TypeError('Failed to fetch'); };
let calls;
const mock = (...handlers) => {
  calls = 0;
  globalThis.fetch = (url) => handlers[Math.min(calls++, handlers.length - 1)](url);
};
beforeEach(() => {
  console.warn = () => {};
  Object.assign(rates, { data: null, status: 'ok' });
});

test('курсы: основной источник и кросс-курс', async () => {
  mock(respond(erApi()));
  assert.equal(await refresh(), true);
  assert.equal(calls, 1);
  assert.equal(rate('EUR', 'TRY'), 100);
  assert.equal(rate('USD', 'BAD'), null);
  assert.equal(rate('USD', 'ZERO'), null);
  assert.equal(freshness(true), 'ok');
  assert.equal(freshness(false), 'offline');
  assert.equal(freshness(true, Date.now() + 72 * 3600e3), 'old');
});

test('курсы: при сбое основного берём запасной', async () => {
  mock(respond({}, 429), respond({ date: '2026-12-25', usd: { usd: 1, eur: 0.9, try: 45 } }));
  assert.equal(await refresh(), true);
  assert.equal(rate('USD', 'TRY'), 45);
  assert.equal(rates.data.dateOnly, true);
});

test('курсы: испорченный ответ не принимается', async () => {
  mock(respond({ rates: { USD: 1 } }), respond({ usd: null }), respond('oops'));
  assert.equal(await refresh(), false);
  assert.equal(rates.data, null);
  assert.equal(freshness(true), 'empty');
});

test('курсы: без сети остаются сохранённые, с пометкой', async () => {
  mock(respond(erApi()));
  await refresh();
  mock(down);
  assert.equal(await refresh(), false);
  assert.equal(rate('USD', 'TRY'), 50);
  assert.equal(freshness(true), 'failed');
});

test('курсы: отстающий запасной источник не затирает свежие', async () => {
  mock(respond(erApi()));
  await refresh();
  mock(down, respond({ date: '2020-01-01', usd: { usd: 1, eur: 0.9, try: 6 } }));
  await refresh();
  assert.equal(rate('USD', 'TRY'), 50);
});

test('автообновление не чаще раза в час, параллельные запросы объединяются', async () => {
  mock(respond(erApi()));
  await Promise.all([refresh(), refresh()]);
  assert.equal(calls, 1);
  refreshIfDue();
  assert.equal(calls, 1);
  refreshIfDue(Date.now() + 2 * 3600e3);
  assert.equal(calls, 2);
  await refresh();
});

test('при запуске без связи предупреждаем, даже если курсы проверены недавно', async () => {
  mock(respond(erApi()));
  await refresh();
  await checkOnWake();
  assert.equal(freshness(true), 'ok');
  mock(down);
  await checkOnWake();
  assert.equal(calls, 1);
  assert.equal(freshness(true), 'failed');
  assert.equal(rate('USD', 'TRY'), 50);
});

test('дата запасного источника не сдвигается', () => {
  assert.equal(new Date(parseCurrencyApi({ date: '2026-12-25', usd: { usd: 1, eur: 1 } }).updated).getDate(), 25);
});

test('service worker сохраняет все файлы приложения', async () => {
  const { readFileSync, readdirSync, existsSync } = await import('node:fs');
  const root = new URL('../', import.meta.url);
  const source = readFileSync(new URL('sw.js', root), 'utf8');
  const files = new Function('self', 'location', `${source}; return FILES;`)({ addEventListener() {} }, {});
  for (const file of files) assert.ok(existsSync(new URL(file, root)), `нет файла ${file}`);
  const needed = [...CURRENCIES.map((c) => c.flag), ...readdirSync(new URL('js', root)).map((f) => `js/${f}`)];
  for (const file of needed) assert.ok(files.includes(file), `${file} не попал в офлайн-кэш`);
});
