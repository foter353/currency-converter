export const $ = (selector, root = document) => root.querySelector(selector);

const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const reducedMotion = () => calm.matches;

export function animate(element, frames, duration, easing = 'cubic-bezier(.2, .8, .2, 1)') {
  if (!calm.matches) element.animate(frames, { duration, easing });
}

export const icon = (name) => `<svg><use href="#i-${name}"/></svg>`;
export const flag = (c, size) => `<img src="${c.flag}" alt="" width="${size}" height="${size}">`;
export const empty = (iconName, title, text) => `<div class="empty">${icon(iconName)}<b>${title}</b><p>${text}</p></div>`;

let toastTimer;
// Без actionText уведомление исчезает само; sticky держится до нажатия на кнопку.
export function toast(text, { actionText = '', onAction, sticky = false } = {}) {
  const box = $('#toast');
  clearTimeout(toastTimer);
  box.hidden = true;
  $('span', box).textContent = text;
  const button = $('button', box);
  button.textContent = actionText;
  button.onclick = () => {
    box.hidden = true;
    onAction?.();
  };
  void box.offsetWidth; // перезапускает анимацию появления
  box.hidden = false;
  if (!sticky) toastTimer = setTimeout(() => (box.hidden = true), actionText ? 5000 : 2200);
}

export function openSheet(dialog) {
  dialog.classList.remove('closing');
  dialog.style.translate = '';
  dialog.showModal();
}

export function closeSheet(dialog) {
  if (!dialog.open || dialog.classList.contains('closing')) return;
  dialog.classList.add('closing');
  setTimeout(() => dialog.close(), calm.matches ? 0 : 280);
}

export function setupSheets() {
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeSheet(dialog);
    });
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog || e.target.closest('[data-close]')) closeSheet(dialog);
    });
  }
  // Список валют можно смахнуть вниз за шапку.
  const dialog = $('#picker');
  const grab = $('.grab', dialog);
  let start = null;
  grab.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    start = e.clientY;
    grab.setPointerCapture(e.pointerId);
  });
  grab.addEventListener('pointermove', (e) => {
    if (start !== null) dialog.style.translate = `0 ${Math.max(0, e.clientY - start)}px`;
  });
  const release = (e) => {
    if (start === null) return;
    const distance = e.clientY - start;
    start = null;
    if (e.type === 'pointerup' && distance > 110) return closeSheet(dialog);
    if (distance > 0) animate(dialog, [{ translate: `0 ${distance}px` }, { translate: '0 0' }], 300);
    dialog.style.translate = '';
  };
  grab.addEventListener('pointerup', release);
  grab.addEventListener('pointercancel', release);
}
