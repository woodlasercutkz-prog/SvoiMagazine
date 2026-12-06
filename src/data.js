import { supabase, getUser } from './supabase.js';
import { fmt, PRICE, img, leaves, empty, gate, $$ } from './ui.js';


// Сетки карточек товаров: ≥3 дочерних элемента, у каждого картинка и цена. Берём самые вложенные.
export function productGrids(root) {
  const all = [...root.querySelectorAll('div,ul,section')].filter((g) =>
    g.children.length >= 2 && [...g.children].every((c) => c.querySelector('img') && /\d\s?₸/.test(c.textContent)));
  return all.filter((g) => !all.some((o) => o !== g && g.contains(o)));
}

export function fillCard(card, p) {
  const offer = [...(p.offers ?? [])].sort((a, b) => a.price - b.price)[0];
  const price = offer?.price ?? 0;
  const im = card.querySelector('img');
  if (im) { im.src = img(p.image); im.alt = p.name; }
  const h = card.querySelector('h1,h2,h3,h4') ?? leaves(card).find((n) => (n.tagName === 'SPAN' || n.tagName === 'A') && !n.classList.contains('material-symbols-outlined') && n.textContent.trim().length > 10 && !PRICE.test(n.textContent.trim()) && !/×|отзыв|корзин|^\d\.\d/i.test(n.textContent.trim())); if (h) h.textContent = p.name;
  [...(card.tagName === 'A' ? [card] : []), ...$$(card, 'a')].forEach((a) => a.setAttribute('href', `#/product?id=${p.id}`));
  for (const n of leaves(card)) {
    const t = n.textContent.trim();
    if (PRICE.test(t)) {
      if (n.className.includes('line-through')) { offer?.old_price ? (n.textContent = `${fmt(offer.old_price)} ₸`) : n.remove(); }
      else n.textContent = `${fmt(price)} ₸`;
    } else if (/×\s*\d+(\s*мес)?$/.test(t)) { const m = t.match(/×\s*(\d+)(\s*мес)?$/), mo = Number(m[1]) || 12; n.textContent = `${fmt(price / mo)} ₸ × ${mo}${m[2] ? ' мес' : ''}`; }
    else if (/₸\/мес/.test(t)) n.textContent = `от ${fmt(price / 12)} ₸/мес`;
    else if (/^\d(\.\d)?\s*\(/.test(t)) n.textContent = `${Number(p.rating || 0).toFixed(1)} (${p.reviews_count || 0} отзывов)`;
  }
  return card;
}

const PRODUCT = 'id,name,image,rating,reviews_count,offers(price,old_price)';

export async function hydrateProducts(root) {
  const { data, error } = await supabase.from('products').select(PRODUCT).order('created_at');
  if (error) return;
  if (!data?.length) return productGrids(root).forEach((g) => g.replaceChildren(empty('Товаров пока нет')));
  for (const grid of productGrids(root)) {
    const tpl = grid.children[0];
    grid.replaceChildren(...data.map((p) => fillCard(tpl.cloneNode(true), p)));
  }
}

export async function hydrateFavorites(root) {
  if (!(await getUser())) return gate(root, 'Войдите, чтобы увидеть избранное');
  const { data, error } = await supabase.from('favorites').select(`products(${PRODUCT})`);
  if (error) return;
  const grid = productGrids(root)[0]; if (!grid) return;
  const items = (data ?? []).map((r) => r.products).filter(Boolean);
  const tpl = grid.children[0];
  grid.replaceChildren(...(items.length ? items.map((p) => fillCard(tpl.cloneNode(true), p)) : [empty('В избранном пока пусто')]));
}

const STATUS = { new: 'Новый', paid: 'Оплачен', shipped: 'В пути', delivered: 'Доставлен', cancelled: 'Отменён', returned: 'Возврат оформлен' };

export async function hydrateOrders(root) {
  const user = await getUser(); if (!user) return gate(root, 'Войдите, чтобы увидеть свои заказы');
  const [{ data: prof }, { data, error }] = await Promise.all([
    supabase.from('profiles').select('full_name,phone').eq('id', user.id).maybeSingle(),
    supabase.from('orders').select('id,status,total,created_at,order_items(name,qty,products(image))').order('created_at', { ascending: false })
  ]);
  const h1 = root.querySelector('h1'); const who = prof?.full_name || prof?.phone; if (h1 && who) h1.textContent = who;
  if (error) return;
  const tpl = root.querySelector('article'); if (!tpl) return;
  const box = tpl.parentElement;
  if (!data.length) return box.replaceChildren(empty('Заказов пока нет'));
  box.replaceChildren(...data.map((o) => {
    const c = tpl.cloneNode(true); const it = o.order_items?.[0];
    for (const n of leaves(c)) {
      const t = n.textContent.trim();
      if (/^№\s/.test(t)) n.textContent = `№ SM-${o.id}`;
      else if (/^от \d/.test(t)) n.textContent = 'от ' + new Date(o.created_at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
      else if (PRICE.test(t)) n.textContent = `${fmt(o.total)} ₸`;
      else if ((n.tagName === 'H3' || n.tagName === 'H2')) n.textContent = it ? it.name + (o.order_items.length > 1 ? ` и ещё ${o.order_items.length - 1}` : '') : '—';
      else if (n.closest('header') && n.tagName === 'SPAN' && !n.className.includes('material') && !/^(№|от )/.test(t)) n.textContent = STATUS[o.status] || o.status;
      else if (/^Продавец:|^Постамат:|Рассрочка|Хранение в постамате/.test(t)) n.remove();
    }
    c.querySelectorAll('a').forEach((a) => { if (/order-detail|^#$/.test(a.getAttribute('href') || '')) a.setAttribute('href', `#/order-detail?id=${o.id}`); });
    const im = c.querySelector('img'); if (im && it?.products?.image) { im.src = img(it.products.image); im.alt = it?.name ?? ''; }
    return c;
  }));
}
