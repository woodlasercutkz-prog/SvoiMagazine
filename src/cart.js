import { supabase, getUser } from './supabase.js';
import { fmt, PRICE, img, leaves, $$, empty, gate, toast } from './ui.js';

const SEL = 'qty,product_id,offer_id,products(id,name,image,offers(id,price,old_price,seller_id,delivery_label,active,sellers(name)))';

function fillOptions(root, selector, opts) {
  const labels = $$(root, selector).map((i) => i.closest('label')).filter(Boolean);
  if (!labels.length) return;
  const tpl = labels[0], parent = tpl.parentElement;
  labels.slice(1).forEach((l) => l.remove());
  const nodes = opts.map((o, i) => {
    const c = tpl.cloneNode(true), inp = c.querySelector('input');
    inp.value = o.value; inp.checked = i === 0;
    const t = leaves(c).filter((n) => n.textContent.trim());
    if (t[0]) t[0].textContent = o.title; if (t[1]) t[1].textContent = o.sub;
    return c;
  });
  tpl.remove(); parent.append(...nodes);
}

function fillItem(item, { p, o, qty }) {
  const im = item.querySelector('img'); im.src = img(p.image); im.alt = p.name;
  let named = false;
  for (const n of leaves(item)) {
    const t = n.textContent.trim();
    if (n.tagName === 'BUTTON' || n.classList.contains('material-symbols-outlined')) continue;
    if (PRICE.test(t)) n.textContent = `${fmt(o.price * qty)} ₸`;
    else if (n.previousElementSibling?.tagName === 'BUTTON' && /^\d+$/.test(t)) n.textContent = qty;
    else if (/Рассрочка|Бонус/.test(t)) n.textContent = `Рассрочка 0-0-12: ${fmt(o.price / 12)} ₸/мес`;
    else if (!named && n.tagName === 'SPAN' && t.length > 3) { n.textContent = p.name; named = true; }
  }
  for (const b of item.querySelectorAll('button')) {
    const t = b.textContent.trim();
    const act = /^[-−]$/.test(t) ? 'dec' : t === '+' ? 'inc' : /delete/.test(t) ? 'del' : null;
    if (act) { b.dataset.cart = act; b.dataset.pid = p.id; b.dataset.qty = qty; }
  }
}

export async function hydrateCart(root) {
  const user = await getUser();
  if (!user) return gate(root, 'Войдите, чтобы увидеть корзину');
  const [{ data, error }, { data: addr }, { data: cards }, { data: prof }] = await Promise.all([
    supabase.from('cart_items').select(SEL),
    supabase.from('addresses').select('id,title,city,street,kind').order('is_default', { ascending: false }),
    supabase.from('payment_methods').select('brand,last4'),
    supabase.from('profiles').select('bonus_balance').eq('id', user.id).maybeSingle()
  ]);
  if (error) return;
  const lines = (data ?? []).map((r) => {
    const offs = (r.products?.offers ?? []).filter((x) => x.active !== false);
    const o = offs.find((x) => x.id === r.offer_id) || [...offs].sort((a, b) => a.price - b.price)[0];
    return o && { p: r.products, o, qty: r.qty };
  }).filter(Boolean);
  const total = lines.reduce((s, l) => s + l.o.price * l.qty, 0), count = lines.reduce((s, l) => s + l.qty, 0);
  const groups = $$(root, 'section').filter((s) => s.querySelector('img'));
  const tpl = groups[0]; if (!tpl) return;
  groups.slice(1).forEach((g) => g.remove());
  const head = tpl.children[0], itemTpl = [...tpl.children].find((c) => c.querySelector('img'));
  const bySeller = new Map();
  lines.forEach((l) => { const k = l.o.seller_id; bySeller.set(k, [...(bySeller.get(k) ?? []), l]); });
  const secs = [...bySeller.values()].map((ls) => {
    const s = tpl.cloneNode(true); [...s.children].filter((c) => c.querySelector('img')).forEach((c) => c.remove());
    const hl = leaves(s.children[0]).filter((n) => n.textContent.trim());
    const name = ls[0].o.sellers?.name ?? '';
    if (hl[0]) hl[0].textContent = /^Продавец:/.test(hl[0].textContent) ? `Продавец: ${name}` : name;
    if (hl[1]) hl[1].textContent = ls[0].o.delivery_label ?? '';
    ls.forEach((l) => { const it = itemTpl.cloneNode(true); fillItem(it, l); s.appendChild(it); });
    return s;
  });
  if (secs.length) tpl.replaceWith(...secs); else tpl.replaceWith(empty('Корзина пуста'));

  const ttl = leaves(root).find((n) => /^Корзина \(\d+\)$/.test(n.textContent.trim())); if (ttl) ttl.textContent = `Корзина (${count})`;
  const clr = $$(root, 'button').find((b) => b.textContent.trim() === 'Очистить');
  if (clr) clr.onclick = async () => { await supabase.from('cart_items').delete().eq('user_id', user.id); window.dispatchEvent(new Event('hashchange')); };
  const sub = leaves(root).find((n) => /товар/.test(n.textContent) && /продавц/.test(n.textContent));
  if (sub) sub.textContent = `Товаров: ${count} • продавцов: ${bySeller.size}`;
  const sum = $$(root, 'aside,footer').find((e) => /Оформить заказ/.test(e.textContent));
  if (sum) for (const n of leaves(sum)) {
    const t = n.textContent.trim();
    if (/^Товары \(/.test(t)) n.textContent = `Товары (${count})`;
    else if (/^\+\s*[\d\s]+₸$/.test(t)) n.textContent = `+ ${fmt(total * 0.05)} ₸`;
    else if (PRICE.test(t)) n.textContent = `${fmt(total)} ₸`;
  }
  const btn = $$(root, 'button').find((b) => /Оформить заказ/.test(b.textContent));
  if (btn && !lines.length) { btn.disabled = true; btn.classList.add('opacity-50'); }

  fillOptions(root, 'input[name="delivery"]', addr?.length
    ? addr.map((a) => ({ value: a.id, title: a.title || a.street || 'Адрес', sub: [a.city, a.street].filter(Boolean).join(', ') }))
    : [{ value: '', title: 'Курьером до двери', sub: 'Адрес уточнит курьер' }, { value: '', title: 'Постамат', sub: 'Выберите постамат при получении' }]);
  fillOptions(root, 'input[name="payment"],input[name="pay_mob"]', [
    ...(cards?.length ? cards.map((c) => ({ value: 'card', title: `${c.brand || 'Карта'} •• ${c.last4}`, sub: `Бонусы: ${fmt(prof?.bonus_balance ?? 0)} ₸` }))
      : [{ value: 'card', title: 'Банковская карта', sub: 'Оплата онлайн • Бонус 5%' }]),
    { value: 'installment', title: 'Рассрочка 0-0-12', sub: `${fmt(total / 12)} ₸ × 12 мес • Без переплаты` }
  ]);
}

// +, −, удалить
export async function cartAction(btn) {
  const user = await getUser(); if (!user) return;
  const { pid, qty, cart } = btn.dataset; const q = Number(qty);
  const t = supabase.from('cart_items');
  const { error } = cart === 'del' || (cart === 'dec' && q <= 1)
    ? await t.delete().match({ user_id: user.id, product_id: pid })
    : await t.update({ qty: cart === 'inc' ? q + 1 : q - 1 }).match({ user_id: user.id, product_id: pid });
  if (error) return toast('Не удалось изменить корзину');
  window.dispatchEvent(new Event('hashchange'));
}
