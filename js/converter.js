import { currency } from './currencies.js';
import { formatAmount, formatRate, formatResult, formatUpdated, parseAmount, pressKey, resultDigits } from './format.js';
import { openPicker } from './picker.js';
import { freshness, rate, rates, refresh } from './rates.js';
import { addHistory, state, update } from './state.js';
import { $, animate, reducedMotion, toast } from './ui.js';

const HISTORY_DELAY = 2000;

const fromCard = $('#from');
const toCard = $('#to');
const resultNum = $('.num', toCard);

let fresh = true; // следующая цифра начнёт новую сумму
let historyTimer = null;
let turns = 0;
let shown = 0;
let frame;

// Уменьшает шрифт, чтобы длинная сумма поместилась в строку.
function fit(num) {
  num.style.fontSize = '';
  const room = num.parentElement.clientWidth;
  if (room && num.offsetWidth > room) {
    num.style.fontSize = `${(parseFloat(getComputedStyle(num).fontSize) * room) / num.offsetWidth}px`;
  }
}

function showCurrency(card, code) {
  if (card.dataset.code === code) return;
  card.dataset.code = code;
  const c = currency(code);
  $('img', card).src = c.flag;
  $('b', card).textContent = c.code;
  $('small', card).textContent = c.name;
}

function showResult(value) {
  cancelAnimationFrame(frame);
  if (value === null) {
    shown = 0;
    resultNum.textContent = '—';
    return fit(resultNum);
  }
  const paint = (v, digits) => {
    resultNum.textContent = formatResult(v, state.to, digits);
    fit(resultNum);
  };
  const start = shown;
  shown = value;
  if (start === value || reducedMotion() || $('#converter').hidden) return paint(value);
  const [, max] = resultDigits(value, state.to);
  const began = performance.now();
  const step = (now) => {
    const t = Math.min(1, Math.max(0, now - began) / 260);
    if (t === 1) return paint(value);
    // Прервать анимацию можно в любой момент: следующая начнётся с видимого числа.
    shown = start + (value - start) * (1 - (1 - t) ** 3);
    paint(shown, [max, max]);
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}

export function statusText() {
  const day = rates.data && formatUpdated(rates.data);
  switch (freshness()) {
    case 'loading': return ['Обновляем курсы…', false];
    case 'empty': return [navigator.onLine
      ? 'Проверьте связь и обновите курсы ещё раз.'
      : 'Нет интернета, а сохранённых курсов пока нет.', true];
    case 'offline': return [`Нет интернета. Курс от ${day} мог устареть.`, true];
    case 'failed': return [`Нет связи. Курс от ${day} мог устареть.`, true];
    case 'old': return [`Курс от ${day} мог устареть.`, true];
    default: return [`Курс обновлён ${day}`, false];
  }
}

export function renderConverter() {
  const { from, to, amount } = state;
  const r = rate(from, to);
  const result = r === null ? null : Number(amount) * r;

  showCurrency(fromCard, from);
  showCurrency(toCard, to);
  fromCard.classList.toggle('typing', !fresh);
  const amountNum = $('.num', fromCard);
  amountNum.textContent = formatAmount(amount);
  fit(amountNum);
  showResult(result);

  $('#rate').textContent = r === null ? 'Курс не загружен' : `1 ${from} = ${formatRate(r)} ${to}`;
  const [text, warn] = statusText();
  $('#status').textContent = text;
  $('#status').classList.toggle('warn', warn);
  $('#refresh').classList.toggle('busy', rates.status === 'loading');

  const resultText = result === null ? 'курс не загружен' : formatResult(result, to);
  fromCard.setAttribute('aria-label', `Из валюты ${currency(from).name}, сумма ${formatAmount(amount)}. Выбрать другую`);
  toCard.setAttribute('aria-label', `В валюту ${currency(to).name}, результат ${resultText}. Выбрать другую`);
  $('#spoken').textContent = `${formatAmount(amount)} ${from} = ${resultText} ${to}`;
}

// Операция попадает в историю, когда пользователь остановился: кнопки «Конвертировать» нет.
export function saveToHistory() {
  if (historyTimer === null) return;
  clearTimeout(historyTimer);
  historyTimer = null;
  const { from, to, amount } = state;
  const r = rate(from, to);
  if (r === null || Number(amount) === 0) return;
  addHistory({ from, to, amount: amount.replace(/\.$/, ''), result: Number(amount) * r, at: Date.now() });
}

function change(patch) {
  clearTimeout(historyTimer);
  historyTimer = setTimeout(saveToHistory, HISTORY_DELAY);
  update(patch);
}

function press(key) {
  const amount = pressKey(state.amount, key, fresh);
  fresh = false;
  change({ amount });
}

export function startFresh() {
  fresh = true;
  renderConverter();
}

export function setPair(patch) {
  fresh = true;
  update(patch);
}

function swap() {
  change({ from: state.to, to: state.from });
  $('#swap').style.setProperty('--turn', `${++turns * 180}deg`);
  const a = $('.cur', fromCard);
  const b = $('.cur', toCard);
  const distance = b.getBoundingClientRect().top - a.getBoundingClientRect().top;
  const glide = (y) => [{ transform: `translateY(${y}px)` }, { transform: 'none' }];
  animate(a, glide(distance), 480, 'cubic-bezier(.3, 1.2, .4, 1)');
  animate(b, glide(-distance), 480, 'cubic-bezier(.3, 1.2, .4, 1)');
}

function choose(side) {
  const other = side === 'from' ? 'to' : 'from';
  openPicker({
    title: side === 'from' ? 'Из какой валюты' : 'В какую валюту',
    selected: state[side],
    onPick(code) {
      if (code === state[side]) return;
      if (code === state[other]) return swap();
      change({ [side]: code });
      animate($('.cur', side === 'from' ? fromCard : toCard), [{ opacity: 0, transform: 'translateY(10px)' }, {}], 400);
    },
  });
}

export async function refreshManually() {
  const ok = await refresh();
  toast(ok ? 'Курсы актуальны' : rates.data ? 'Не удалось обновить курсы' : 'Не удалось загрузить курсы');
}

export function setupConverter() {
  const keypad = $('.keypad');
  // pointerdown, а не click: при быстром наборе двумя пальцами не теряются цифры.
  keypad.addEventListener('pointerdown', (e) => {
    const key = e.target.closest('[data-key]');
    if (key && e.button === 0) press(key.dataset.key);
  });
  // Нажатие с клавиатуры (Enter на кнопке) и из программ экранного доступа.
  keypad.addEventListener('click', (e) => {
    const key = e.target.closest('[data-key]');
    if (key && e.detail === 0) press(key.dataset.key);
  });

  fromCard.addEventListener('click', () => choose('from'));
  toCard.addEventListener('click', () => choose('to'));
  $('#swap').addEventListener('click', swap);
  $('#refresh').addEventListener('click', refreshManually);
  addEventListener('resize', () => [fromCard, toCard].forEach((card) => fit($('.num', card))));

  const active = () => !$('#converter').hidden && !$('dialog[open]');
  const keys = { ',': '.', '.': '.', Backspace: 'back', Delete: 'clear', Escape: 'clear' };
  addEventListener('keydown', (e) => {
    if (!active() || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = /^\d$/.test(e.key) ? e.key : keys[e.key];
    if (!key) return;
    e.preventDefault();
    press(key);
    const button = $(`[data-key="${key}"]`);
    button.classList.add('down');
    setTimeout(() => button.classList.remove('down'), 90);
  });
  addEventListener('paste', (e) => {
    const amount = active() && parseAmount(e.clipboardData.getData('text'));
    if (!amount) return;
    fresh = false;
    change({ amount });
  });
}
