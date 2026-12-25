const MAX_INT = 12;
const MAX_FRACTION = 4;

// Сумма хранится строкой вида «1234.5»: так не теряется то, что пользователь ещё дописывает.
// fresh: первая цифра начинает новое число, как в калькуляторе.
export function pressKey(raw, key, fresh = false) {
  if (key === 'clear') return '0';
  if (key === 'back') return raw.slice(0, -1) || '0';
  if (fresh) raw = '0';
  if (key === '.') return raw.includes('.') ? raw : raw + '.';
  const [int, fraction] = raw.split('.');
  if (fraction !== undefined) return fraction.length < MAX_FRACTION ? raw + key : raw;
  if (int === '0') return key;
  return int.length < MAX_INT ? raw + key : raw;
}

// Разбирает вставленный текст: «1 234,56», «$1,234.56», «1.234,56». null, если числа нет.
export function parseAmount(text) {
  if (!/\d/.test(text)) return null;
  let s = text.replace(/[^\d.,]/g, '').replace(/[.,]+$/, '');
  const last = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  if (last >= 0) {
    const separators = s.match(/[.,]/g);
    const mixed = new Set(separators).size > 1;
    // «1,234» и «1.234.567»: разделитель тысяч, а не дробная часть.
    const grouping = !mixed && (separators.length > 1 || /^[1-9]\d{0,2}[.,]\d{3}$/.test(s));
    const int = s.slice(0, last).replace(/[.,]/g, '');
    const fraction = s.slice(last + 1);
    s = grouping ? int + fraction : `${int || 0}.${fraction.slice(0, MAX_FRACTION)}`;
  }
  s = s.replace(/^0+(?=\d)/, '');
  return s.split('.')[0].length <= MAX_INT ? s : null;
}

const formatters = new Map();
function number(value, min, max) {
  const key = `${min}/${max}`;
  if (!formatters.has(key)) {
    formatters.set(key, new Intl.NumberFormat('ru-RU', { minimumFractionDigits: min, maximumFractionDigits: max }));
  }
  return formatters.get(key).format(value);
}

export function formatAmount(raw) {
  const [int, fraction] = raw.split('.');
  return number(Number(int), 0, 0) + (fraction === undefined ? '' : ',' + fraction);
}

const currencyDigits = (code) =>
  new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits;

// У маленьких чисел оставляем четыре значащие цифры, иначе 1 UZS превратится в «0,00 USD».
const smallDigits = (value) => Math.min(12, 3 - Math.floor(Math.log10(value)));

export function resultDigits(value, code) {
  if (value === 0) return [0, 0];
  if (value < 1) return [2, smallDigits(value)];
  if (value < 100) return [2, 2];
  if (value >= 1e12) return [0, 0];
  const digits = currencyDigits(code);
  return [digits, digits];
}

export const formatResult = (value, code, digits = resultDigits(value, code)) => number(value, ...digits);

export const formatRate = (rate) => number(rate, 2, rate < 1 ? smallDigits(rate) : 4);

const time = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });
const shortDay = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
const longDay = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
const longDayYear = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

export const formatTime = (ms) => time.format(ms);

export const formatUpdated = ({ updated, dateOnly }) =>
  shortDay.format(updated).replace('.', '') + (dateOnly ? '' : `, ${time.format(updated)}`);

export function formatDay(ms, now = Date.now()) {
  const day = new Date(ms).toDateString();
  const today = new Date(now);
  if (day === today.toDateString()) return 'Сегодня';
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (day === yesterday.toDateString()) return 'Вчера';
  return (new Date(ms).getFullYear() === today.getFullYear() ? longDay : longDayYear).format(ms);
}
