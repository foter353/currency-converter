import { renderConverter, saveToHistory, setupConverter, startFresh } from './converter.js';
import { renderFavorites, setupFavorites } from './favorites.js';
import { renderHistory, setupHistory } from './history.js';
import { setupPicker } from './picker.js';
import { checkOnWake, refresh, refreshIfDue } from './rates.js';
import { changes, state, update } from './state.js';
import { $, setupSheets, toast } from './ui.js';

const TABS = { converter: renderConverter, favorites: renderFavorites, history: renderHistory };
let tab = 'converter';

function renderTheme() {
  const dark = state.theme === 'dark';
  document.documentElement.dataset.theme = state.theme;
  $('meta[name=theme-color]').content = dark ? '#000000' : '#f2f2f7';
  $('#theme use').setAttribute('href', dark ? '#i-sun' : '#i-moon');
  $('#theme').setAttribute('aria-label', dark ? 'Включить светлую тему' : 'Включить тёмную тему');
}

function openTab(name) {
  saveToHistory();
  tab = name;
  Object.keys(TABS).forEach((key, i) => {
    $(`#${key}`).hidden = key !== name;
    $(`[data-tab=${key}]`).ariaCurrent = key === name ? 'page' : null;
    if (key === name) $('nav').style.setProperty('--tab', i);
  });
  TABS[name]();
}

// Чёрный экран запуска вместо белой вспышки. iOS берёт его из страницы при добавлении на экран «Домой».
function addLaunchScreen() {
  const canvas = document.createElement('canvas');
  canvas.width = screen.width * devicePixelRatio;
  canvas.height = screen.height * devicePixelRatio;
  canvas.getContext('2d').fillRect(0, 0, canvas.width, canvas.height);
  const link = document.createElement('link');
  link.rel = 'apple-touch-startup-image';
  link.href = canvas.toDataURL();
  document.head.append(link);
}

setupSheets();
setupPicker();
setupConverter();
setupFavorites(() => openTab('converter'));
setupHistory(() => openTab('converter'));
renderTheme();
openTab('converter');

changes.addEventListener('change', () => TABS[tab]());
$('nav').addEventListener('click', (e) => {
  const name = e.target.closest('[data-tab]')?.dataset.tab;
  if (name && name !== tab) openTab(name);
});
$('#theme').addEventListener('click', () => {
  update({ theme: state.theme === 'dark' ? 'light' : 'dark' });
  renderTheme();
});

checkOnWake();
setInterval(() => document.visibilityState === 'visible' && refreshIfDue(), 30e3);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') return saveToHistory();
  startFresh();
  checkOnWake();
});
addEventListener('online', refresh);
addEventListener('offline', () => TABS[tab]());

// Без этого обработчика Safari на iPhone не применяет :active.
document.addEventListener('touchstart', () => {}, { passive: true });

// navigator.standalone есть только на iPhone и iPad; false означает обычную вкладку Safari.
if (navigator.standalone === false) {
  addLaunchScreen();
  if (!state.installHintSeen) {
    toast('Установить: «Поделиться» → «На экран “Домой”»', {
      actionText: 'Понятно',
      sticky: true,
      onAction: () => update({ installHintSeen: true }),
    });
  }
}

navigator.serviceWorker?.register('sw.js').catch((error) => console.warn('Офлайн-режим недоступен:', error));
