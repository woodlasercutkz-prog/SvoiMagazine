const BASE = import.meta.env.BASE_URL;
export const fmt = (n) => Math.round(n).toLocaleString('ru-RU').replace(/\u00a0/g, ' ');
export const PRICE = /^[\d\s\u00a0]+₸$/;
export const PH = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#eceef1"/><text x="100" y="112" font-size="14" text-anchor="middle" fill="#8b93a1" font-family="sans-serif">нет фото</text></svg>');
export const img = (p) => (!p ? PH : /^https?:/.test(p) ? p : BASE + p);
export const leaves = (el) => [...el.querySelectorAll('*')].filter((n) => !n.children.length);
export const $$ = (el, s) => [...el.querySelectorAll(s)];

export function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.innerHTML = `<div class="bg-on-surface text-on-primary font-label text-label-lg px-gutter-lg py-gutter-md rounded-md shadow-md">${msg}</div>`;
  clearTimeout(t._t); t._t = setTimeout(() => (t.innerHTML = ''), 2600);
}

export const empty = (text) => {
  const d = document.createElement('div');
  d.className = 'col-span-full text-center py-gutter-xl font-body text-body-md text-on-surface-variant';
  d.textContent = text; return d;
};

const BTN = 'inline-flex items-center justify-center px-gutter-xl py-gutter-md rounded bg-gradient-to-r from-primary to-secondary text-on-primary font-label text-label-lg hover:opacity-90';
// Карточка вместо содержимого экрана (вход / создание магазина)
export function gate(root, text, action) {
  const main = root.querySelector('main') || root;
  main.innerHTML = `<div class="max-w-md mx-auto my-gutter-xl bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-md text-center">
    <p class="font-body text-body-md text-on-surface">${text}</p>${action ?? `<a href="#login" class="${BTN}">Войти</a>`}</div>`;
}
export const BUTTON_CLASS = BTN;

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const param = (k) => new URLSearchParams(location.hash.split('?')[1] || '').get(k);
export const L = (el) => leaves(el).filter((n) => n.textContent.trim() && !n.classList.contains('material-symbols-outlined'));

// Окно с полями ввода → Promise<{поле: значение} | null>
export function modal(title, fields, ok = 'Сохранить', note) {
  return new Promise((res) => {
    const o = document.createElement('div');
    o.className = 'fixed inset-0 z-[100] bg-black/40 flex items-center justify-center p-gutter-md';
    const inp = 'rounded border border-outline-variant px-gutter-md py-gutter-md font-body text-body-md font-normal';
    o.innerHTML = `<form class="bg-surface-container-lowest rounded-md p-gutter-xl w-full max-w-md flex flex-col gap-gutter-md">
      <h2 class="font-display text-headline-sm">${esc(title)}</h2>${note ? `<p class="text-body-sm text-on-surface-variant">${esc(note)}</p>` : ''}
      ${fields.map((f) => `<label class="flex flex-col gap-1 font-label text-label-md">${esc(f.label)}<input name="${f.name}" value="${esc(f.value)}" ${f.required ? 'required' : ''} maxlength="${f.max ?? 80}" ${f.pattern ? `pattern="${f.pattern}"` : ''} inputmode="${f.mode ?? 'text'}" class="${inp}"></label>`).join('')}
      <div class="flex gap-gutter-md justify-end"><button type="button" data-x class="px-gutter-lg py-gutter-md rounded border border-outline-variant">Отмена</button><button class="${BTN}">${esc(ok)}</button></div></form>`;
    const done = (v) => { o.remove(); res(v); };
    o.querySelector('[data-x]').onclick = () => done(null);
    o.querySelector('form').onsubmit = (e) => { e.preventDefault(); done(Object.fromEntries(new FormData(e.target))); };
    document.body.appendChild(o); o.querySelector('input')?.focus();
  });
}
