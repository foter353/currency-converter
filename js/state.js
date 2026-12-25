import { currency } from './currencies.js';

const KEY = 'fx.state';
const HISTORY_LIMIT = 100;

const DEFAULTS = {
  from: 'USD',
  to: 'TRY',
  amount: '100',
  base: 'TRY',
  favorites: ['USD', 'EUR', 'TRY', 'KZT', 'RUB'],
  history: [],
  theme: 'dark',
  installHintSeen: false,
};

export function readJSON(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

// Без хранилища (приватный режим, нет места) приложение работает, просто ничего не запоминает.
export function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

const isAmount = (v) => typeof v === 'string' && /^\d{1,12}(\.\d{0,4})?$/.test(v);
const isEntry = (e) =>
  e && currency(e.from) && currency(e.to) && isAmount(e.amount) && Number.isFinite(e.result) && Number.isFinite(e.at);

// Повреждённые поля заменяются значениями по умолчанию, остальные сохраняются.
export function sanitize(saved) {
  const s = { ...DEFAULTS, ...saved };
  for (const key of ['from', 'to', 'base']) if (!currency(s[key])) s[key] = DEFAULTS[key];
  if (!isAmount(s.amount)) s.amount = DEFAULTS.amount;
  s.favorites = Array.isArray(s.favorites) ? [...new Set(s.favorites)].filter(currency) : DEFAULTS.favorites;
  s.history = Array.isArray(s.history) ? s.history.filter(isEntry) : [];
  if (s.theme !== 'light') s.theme = 'dark';
  return s;
}

export const state = sanitize(readJSON(KEY));
export const changes = new EventTarget();

export function update(patch) {
  Object.assign(state, patch);
  writeJSON(KEY, state);
  changes.dispatchEvent(new Event('change'));
}

export function toggleFavorite(code) {
  const { favorites } = state;
  update({ favorites: favorites.includes(code) ? favorites.filter((c) => c !== code) : [...favorites, code] });
}

export function addHistory(entry) {
  const last = state.history[0];
  if (last && ['from', 'to', 'amount'].every((k) => last[k] === entry[k])) return;
  update({ history: [entry, ...state.history].slice(0, HISTORY_LIMIT) });
}
