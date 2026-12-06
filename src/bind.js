import { hydrateProducts, hydrateFavorites, hydrateOrders } from './data.js';
import { hydrateCart, cartAction } from './cart.js';
import { hydrateCabinet, hydrateAddProduct, hydrateSellerCatalog, sellerClick, sellerChange } from './seller.js';
import { hydrateAddresses, hydrateCards, hydrateReturns, hydrateReview, hydrateReviews, buyerClick } from './buyer.js';
import { hydrateProduct, hydrateChat, hydrateHelp } from './shop.js';
import { hydrateOrderDetail, hydrateReturnStatus } from './order.js';
import { hydrateSellerReviews, hydrateSellerReturns, hydrateSellerPromos } from './seller2.js';
import { hydrateSellerSettings, hydrateSellerLogistics, hydrateSellerStaff } from './seller3.js';
import { hydrateSellerAnalytics, hydrateSellerFinance, hydrateSellerDelivery, hydrateSellerApi } from './seller4.js';
import { hydrateNotifications, hydrateBonusHistory, hydrateInstallments, hydrateGift, hydrateCompare, hydrateStorefront } from './buyer2.js';
import { toast, leaves } from './ui.js';
import { supabase, getUser, findProduct, addToCart, toggleFavorite, counts, createOrder } from './supabase.js';

const cardName = (el) => {
  const card = el.closest('article, li, [data-product], .rounded-md, .rounded-lg') || el.parentElement;
  const h = card.querySelector('h1,h2,h3,h4,[class*="title-md"],[class*="headline"]');
  return (h?.textContent || '').trim();
};

async function paintBadges(root) {
  const user = await getUser();
  let cart = 0, fav = 0, orders = 0, name = 'Войти';
  if (user) {
    const [c, p] = await Promise.all([counts(), supabase.from('profiles').select('full_name,phone').eq('id', user.id).maybeSingle()]);
    ({ cart, fav, orders } = c); const f = p.data?.full_name?.trim();
    name = f ? f.split(/\s+/).map((w, i) => (i ? w[0] + '.' : w)).join(' ') : (p.data?.phone || 'Профиль');
  }
  const put = (href, n) => root.querySelectorAll(`a[href="${href}"] [data-component-id="badge-numeric"] span`).forEach((s) => (s.textContent = n));
  put('#cart', cart); put('#favorites', fav);
  root.querySelectorAll('aside a[href="#orders"],aside a[href="#favorites"]').forEach((a) => leaves(a).filter((n) => /^\d+$/.test(n.textContent.trim())).forEach((n) => (n.textContent = a.getAttribute('href') === '#orders' ? orders : fav)));
  root.querySelectorAll('.material-symbols-outlined').forEach((ic) => {
    if (ic.textContent.trim() !== 'account_circle') return;
    const btn = ic.closest('button'); const lab = btn && leaves(btn).find((n) => n !== ic && n.textContent.trim());
    if (lab) lab.textContent = name; if (btn) btn.onclick = () => { location.hash = user ? '#/orders' : '#/login'; };
  });
}

export function bindScreen(slug, root) {
  if (!supabase) return;                 // демо-режим
  paintBadges(root);
  if (slug === 'cart') hydrateCart(root).then(() => paintBadges(root));
  if (slug === 'notifications') hydrateNotifications(root);
  if (slug === 'bonus-history') hydrateBonusHistory(root);
  if (slug === 'installments') hydrateInstallments(root);
  if (slug === 'gift') hydrateGift(root);
  if (slug === 'compare') hydrateCompare(root);
  if (slug === 'storefront') hydrateStorefront(root);
  if (slug === 'order-detail') hydrateOrderDetail(root);
  if (slug === 'return-status') hydrateReturnStatus(root);
  if (slug === 'product') hydrateProduct(root);
  if (slug === 'chat') hydrateChat(root);
  if (slug === 'help') hydrateHelp(root);
  if (slug === 'addresses') hydrateAddresses(root);
  if (slug === 'cards') hydrateCards(root);
  if (slug === 'returns') hydrateReturns(root);
  if (slug === 'review') hydrateReview(root);
  if (slug === 'reviews') hydrateReviews(root);
  if (slug === 'seller-analytics') hydrateSellerAnalytics(root);
  if (slug === 'seller-finance') hydrateSellerFinance(root);
  if (slug === 'seller-delivery') hydrateSellerDelivery(root);
  if (slug === 'seller-api') hydrateSellerApi(root);
  if (slug === 'seller-settings') hydrateSellerSettings(root);
  if (slug === 'seller-logistics') hydrateSellerLogistics(root);
  if (slug === 'seller-staff') hydrateSellerStaff(root);
  if (slug === 'seller-reviews') hydrateSellerReviews(root);
  if (slug === 'seller-returns') hydrateSellerReturns(root);
  if (slug === 'seller-promos') hydrateSellerPromos(root);
  if (slug === 'seller-cabinet') hydrateCabinet(root);
  if (slug === 'add-product') hydrateAddProduct(root);
  if (slug === 'seller-catalog') hydrateSellerCatalog(root);
  if (slug === 'login') bindAuth(root);
  if (slug === 'home' || slug === 'catalog') hydrateProducts(root);
  if (slug === 'favorites') hydrateFavorites(root);
  if (slug === 'orders') hydrateOrders(root);
}

// ---- делегирование кликов: корзина, избранное, оформление ----
document.addEventListener('click', (e) => { if (supabase) { sellerClick(e); buyerClick(e); } });
document.addEventListener('change', (e) => { if (supabase) sellerChange(e); });
document.addEventListener('click', async (e) => {
  if (!supabase) return;
  const act = e.target.closest('button[data-cart]'); if (act) return cartAction(act);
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
    const addr = document.querySelector('input[name="delivery"]:checked')?.value;
    const pay = document.querySelector('input[name="payment"]:checked, input[name="pay_mob"]:checked')?.value || 'card';
    const { data, error } = await createOrder(/^[0-9a-f-]{36}$/.test(addr || '') ? addr : null, pay);
    if (error) return toast('Не удалось оформить заказ');
    toast(`Заказ № ${data} оформлен`); location.hash = '#/orders'; return;
  }
  const direct = btn.dataset.pid && { id: btn.dataset.pid };
  const p = direct || await findProduct(cardName(btn) || document.querySelector('h1')?.textContent || '');
  if (!p) return toast('Товар не найден в базе');
  if (isHeart) { const on = await toggleFavorite(p.id); toast(on ? 'Добавлено в избранное' : 'Убрано из избранного'); }
  else { toast((await addToCart(p.id, btn.dataset.offer || null)) ? 'Добавлено в корзину' : 'Ошибка корзины'); }
  paintBadges(document);
  if (isHeart && location.hash === '#/favorites') window.dispatchEvent(new Event('hashchange'));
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
