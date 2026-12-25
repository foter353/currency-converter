import { setPair, statusText } from './converter.js';
import { currency } from './currencies.js';
import { formatRate } from './format.js';
import { openPicker, star } from './picker.js';
import { rate } from './rates.js';
import { state, toggleFavorite, update } from './state.js';
import { $, empty, flag, icon, toast } from './ui.js';

export function renderFavorites() {
  const { base, favorites } = state;
  $('#base').innerHTML = `${flag(currency(base), 26)}Курсы к ${base}${icon('chevron')}`;
  $('#favorites-list').innerHTML = favorites.length
    ? `<div class="rows">${favorites.map((code, i) => {
        const c = currency(code);
        const r = rate(code, base);
        return `
          <div class="row" style="--i:${Math.min(i, 12)}">
            <button type="button" class="main" data-code="${code}">
              ${flag(c, 40)}
              <span class="who"><b>${code}</b><small>${c.name}</small></span>
              <span class="value"><b>${r === null ? '—' : formatRate(r)}</b><small>${base}</small></span>
            </button>
            ${star(c)}
          </div>`;
      }).join('')}</div>`
    : empty('star', 'Избранных пока нет', 'Нажмите «+», чтобы добавить валюты, которыми пользуетесь чаще всего.');
  const [text, warn] = statusText();
  $('#favorites-status').textContent = text;
  $('#favorites-status').classList.toggle('warn', warn);
}

export function setupFavorites(openConverter) {
  $('#favorites-list').addEventListener('click', (e) => {
    const starred = e.target.closest('[data-star]')?.dataset.star;
    if (starred) {
      const before = state.favorites;
      toggleFavorite(starred);
      return toast(`Убрано из избранного: ${starred}`, {
        actionText: 'Вернуть',
        onAction: () => update({ favorites: before }),
      });
    }
    const code = e.target.closest('[data-code]')?.dataset.code;
    if (!code) return;
    const { from, to } = state;
    setPair({ from: code, to: to === code ? from : to });
    openConverter();
  });
  $('#add-favorite').addEventListener('click', () =>
    openPicker({ title: 'Добавить в избранное', keepOpen: true, onPick: toggleFavorite }));
  $('#base').addEventListener('click', () =>
    openPicker({ title: 'Показывать курсы к', selected: state.base, onPick: (base) => update({ base }) }));
}
