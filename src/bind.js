import { supabase, getUser, findProduct, addToCart, toggleFavorite, counts, createOrder } from './supabase.js';

function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.innerHTML = `<div class="bg-on-surface text-on-primary font-label text-label-lg px-gutter-lg py-gutter-md rounded-md shadow-md">${msg}</div>`;
  clearTimeout(t._t); t._t = setTimeout(() => (t.innerHTML = ''), 2600);
}

const cardName = (el) => {
  const card = el.closest('article, li, [data-product], .rounded-md, .rounded-lg') || el.parentElement;
  const h = card.querySelector('h1,h2,h3,h4,[class*="title-md"],[class*="headline"]');
  return (h?.textContent || '').trim();
};

async function paintBadges(root) {
  if (!supabase || !(await getUser())) return;
  const { cart, fav } = await counts();
  const put = (href, n) => root.querySelectorAll(`a[href="${href}"] [data-component-id="badge-numeric"] span`).forEach((s) => (s.textContent = n));
  put('#cart', cart); put('#favorites', fav);
}

export function bindScreen(slug, root) {
  if (!supabase) return;                 // демо-режим
  paintBadges(root);
  if (slug === 'login') bindAuth(root);
}

// ---- делегирование кликов: корзина, избранное, оформление ----
document.addEventListener('click', async (e) => {
  if (!supabase) return;
  const btn = e.target.closest('button');
  if (!btn) return;
  const text = btn.textContent.trim();
  const isHeart = btn.querySelector('.material-symbols-outlined')?.textContent.trim() === 'favorite';
  const isCart = /в корзину|выбрать$/i.test(text) && !/продавца/i.test(text);
  const isCheckout = /оформить заказ/i.test(text);
  if (!isHeart && !isCart && !isCheckout) return;

  const user = await getUser();
  if (!user) { toast('Войдите, чтобы продолжить'); location.hash = '#/login'; return; }

  if (isCheckout) {
    const { data, error } = await createOrder();
    if (error) return toast('Не удалось оформить заказ');
    toast(`Заказ № ${data} оформлен`); location.hash = '#/orders'; return;
  }
  const p = await findProduct(cardName(btn) || document.querySelector('h1')?.textContent || '');
  if (!p) return toast('Товар не найден в базе');
  if (isHeart) { const on = await toggleFavorite(p.id); toast(on ? 'Добавлено в избранное' : 'Убрано из избранного'); }
  else { toast((await addToCart(p.id)) ? 'Добавлено в корзину' : 'Ошибка корзины'); }
  paintBadges(document);
});

// ---- вход по телефону + 6-значный код ----
function bindAuth(root) {
  const phoneForm = root.querySelector('#auth-phone-step');
  const otpForm = root.querySelector('#auth-otp-step');
  if (!phoneForm || !otpForm) return;
  let phone = '';
  phoneForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = phoneForm.querySelector('input[type="tel"]').value.replace(/\D/g, '');
    phone = '+7' + raw.slice(-10);
    const name = phoneForm.querySelector('input[type="text"]')?.value.trim();
    const { error } = await supabase.auth.signInWithOtp({ phone, options: { data: name ? { full_name: name } : {} } });
    if (error) return toast('Не удалось отправить код');
    phoneForm.classList.add('hidden'); otpForm.classList.remove('hidden');
  });
  otpForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const token = otpForm.querySelector('input').value.trim();
    const { error } = await supabase.auth.verifyOtp({ phone, token, type: 'sms' });
    if (error) return toast('Неверный код');
    toast('Вы вошли'); location.hash = '#/home';
  });
}
