import { setPair } from './converter.js';
import { currency } from './currencies.js';
import { formatAmount, formatDay, formatResult, formatTime } from './format.js';
import { state, update } from './state.js';
import { $, closeSheet, empty, flag, openSheet } from './ui.js';

const row = (entry, index) => `
  <div class="row" style="--i:${Math.min(index, 12)}">
    <button type="button" class="main" data-index="${index}">
      <span class="pair">${flag(currency(entry.from), 28)}${flag(currency(entry.to), 28)}</span>
      <span class="who">
        <small>${formatAmount(entry.amount)} ${entry.from}</small>
        <b>${formatResult(entry.result, entry.to)} ${entry.to}</b>
      </span>
      <span class="value">${formatTime(entry.at)}</span>
    </button>
  </div>`;

export function renderHistory() {
  const { history } = state;
  $('#clear-history').hidden = !history.length;
  let html = '';
  let day = '';
  history.forEach((entry, index) => {
    const next = formatDay(entry.at);
    if (next !== day) html += `${day && '</div>'}<h3>${next}</h3><div class="rows">`;
    day = next;
    html += row(entry, index);
  });
  $('#history-list').innerHTML = html
    ? `${html}</div>`
    : empty('clock', 'История пуста', 'Здесь появятся ваши последние конвертации.');
}

export function setupHistory(openConverter) {
  $('#history-list').addEventListener('click', (e) => {
    const index = e.target.closest('[data-index]')?.dataset.index;
    if (index === undefined) return;
    const { from, to, amount } = state.history[index];
    setPair({ from, to, amount });
    openConverter();
  });
  $('#clear-history').addEventListener('click', () => openSheet($('#confirm')));
  $('#confirm-yes').addEventListener('click', () => {
    closeSheet($('#confirm'));
    update({ history: [] });
  });
}
