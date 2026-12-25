import { CURRENCIES, currency, search } from './currencies.js';
import { changes, state, toggleFavorite } from './state.js';
import { $, closeSheet, empty, flag, icon, openSheet } from './ui.js';

const dialog = $('#picker');
const list = $('#picker-list');
const input = $('#search');
let options = {};

export const star = ({ code, name }) => {
  const on = state.favorites.includes(code);
  return `<button type="button" class="star" data-star="${code}" aria-pressed="${on}" aria-label="${name}: ${on ? 'убрать из избранного' : 'добавить в избранное'}">${icon('star')}</button>`;
};

const row = (c, i) => `
  <div class="row" style="--i:${Math.min(i, 12)}">
    <button type="button" class="main" data-code="${c.code}">
      ${flag(c, 38)}
      <span class="who"><b>${c.code}</b><small>${c.name}</small></span>
      ${c.code === options.selected ? `<span class="tick">${icon('check')}</span>` : ''}
    </button>
    ${star(c)}
  </div>`;

const section = (title, items) => (items.length ? `<h3>${title}</h3><div class="rows">${items.map(row).join('')}</div>` : '');

function render() {
  if (input.value.trim()) {
    const found = search(input.value);
    list.innerHTML = found.length
      ? section('Найдено', found)
      : empty('search', 'Ничего не найдено', 'Проверьте название или введите код, например USD.');
  } else {
    const { favorites } = state;
    list.innerHTML = section('Избранные', favorites.map(currency))
      + section('Все валюты', CURRENCIES.filter((c) => !favorites.includes(c.code)));
  }
  list.scrollTop = 0;
}

// onPick вызывается с кодом выбранной валюты; keepOpen оставляет список открытым.
export function openPicker(next) {
  options = next;
  input.value = '';
  $('#picker-title').textContent = next.title;
  render();
  openSheet(dialog);
  // На телефоне не поднимаем клавиатуру: нужная валюта обычно уже видна.
  if (matchMedia('(hover: hover)').matches) input.focus();
}

export function setupPicker() {
  input.addEventListener('input', render);
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    if (input.value.trim() && !options.keepOpen) $('[data-code]', list)?.click();
    else input.blur();
  });
  list.addEventListener('click', (e) => {
    const code = e.target.closest('[data-star]')?.dataset.star;
    if (code) return toggleFavorite(code);
    const picked = e.target.closest('[data-code]')?.dataset.code;
    if (!picked) return;
    if (!options.keepOpen) closeSheet(dialog);
    options.onPick(picked);
  });
  // Меняем только звёздочки, чтобы строки не прыгали под пальцем.
  changes.addEventListener('change', () => {
    if (!dialog.open) return;
    for (const button of list.querySelectorAll('[data-star]')) button.outerHTML = star(currency(button.dataset.star));
  });
}
