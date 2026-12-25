import { changes, readJSON, writeJSON } from './state.js';

const KEY = 'fx.rates';
const HOUR = 3600e3;
const RETRY = 25e3;
const OLD = 48 * HOUR;

// Курсы в обоих источниках обновляются раз в сутки. Запасной нужен, если основной недоступен.
const SOURCES = [
  { url: 'https://open.er-api.com/v6/latest/USD', parse: parseErApi },
  { url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json', parse: parseCurrencyApi },
  { url: 'https://latest.currency-api.pages.dev/v1/currencies/usd.min.json', parse: parseCurrencyApi },
];

function validate(data) {
  const table = Object.fromEntries(Object.entries(data?.table ?? {}).filter(([, v]) => Number.isFinite(v) && v > 0));
  if (table.USD !== 1 || !table.EUR || !(data.updated > 0)) throw new Error('Неверный ответ сервера курсов');
  return { ...data, table };
}

export function parseErApi(json) {
  return validate({ table: json.rates, updated: json.time_last_update_unix * 1000, dateOnly: false });
}

export function parseCurrencyApi(json) {
  const table = Object.fromEntries(Object.entries(json.usd ?? {}).map(([code, rate]) => [code.toUpperCase(), rate]));
  // Источник сообщает только дату. Местная полночь, чтобы число не сдвинулось из-за часового пояса.
  return validate({ table, updated: new Date(`${json.date}T00:00`).getTime(), dateOnly: true });
}

function loadSaved() {
  try {
    return validate(readJSON(KEY));
  } catch {
    return null;
  }
}

const saved = loadSaved();
export const rates = {
  data: saved, // { table: { код: единиц за 1 USD }, updated, dateOnly, checked }
  status: 'ok', // ok | loading | failed
};

let lastAttempt = 0;
let running = null;

function setStatus(status) {
  rates.status = status;
  changes.dispatchEvent(new Event('change'));
}

async function fetchRates() {
  for (const { url, parse } of SOURCES) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(8000), cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return parse(await response.json());
    } catch (error) {
      console.warn('Источник курсов недоступен:', url, error);
    }
  }
  return null;
}

// Возвращает true, если связаться с источником удалось.
export function refresh() {
  running ??= (async () => {
    lastAttempt = Date.now();
    setStatus('loading');
    const fresh = await fetchRates();
    if (fresh) {
      // Запасной источник может отставать: более свежие сохранённые курсы не затираем.
      const newest = rates.data?.updated > fresh.updated ? rates.data : fresh;
      rates.data = { ...newest, checked: Date.now() };
      writeJSON(KEY, rates.data);
    }
    running = null;
    setStatus(fresh ? 'ok' : 'failed');
    return Boolean(fresh);
  })();
  return running;
}

export function refreshIfDue(now = Date.now()) {
  const due = rates.data && rates.status !== 'failed' ? now - rates.data.checked > HOUR : now - lastAttempt > RETRY;
  if (due) refresh();
  return due;
}

// navigator.onLine врёт в Wi-Fi без интернета, поэтому при запуске и возврате проверяем связь запросом.
// HEAD к своему же сайту: service worker его не перехватывает, а лимит источника курсов не тратится.
export async function checkOnWake() {
  if (refreshIfDue()) return;
  try {
    await fetch('manifest.webmanifest', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(6000) });
  } catch {
    if (rates.status === 'ok') setStatus('failed');
  }
}

export function rate(from, to) {
  const table = rates.data?.table;
  return table?.[from] && table[to] ? table[to] / table[from] : null;
}

// Что сказать пользователю о свежести курсов: ok | loading | empty | offline | failed | old
export function freshness(online = navigator.onLine, now = Date.now()) {
  if (rates.status === 'loading') return 'loading';
  if (!rates.data) return 'empty';
  if (!online) return 'offline';
  if (rates.status === 'failed') return 'failed';
  return now - rates.data.updated > OLD ? 'old' : 'ok';
}
