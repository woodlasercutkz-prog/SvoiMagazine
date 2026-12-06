import { supabase, getUser } from './supabase.js';
import { fmt, PRICE, img, leaves, $$, empty, gate, toast, esc, param, L } from './ui.js';
import { compareToggle } from './buyer2.js';

const hhmm = (d) => new Date(d).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

// ---------- Карточка товара ----------
export async function hydrateProduct(root) {
  let id = param('id');
  if (!id) id = (await supabase.from('products').select('id').order('created_at').limit(1)).data?.[0]?.id;
  if (!id) return gate(root, 'Товаров пока нет', '<a href="#catalog" class="underline">В каталог</a>');
  const { data: p } = await supabase.from('products').select('id,name,sku,image,rating,reviews_count,offers(id,price,old_price,delivery_label,seller_id,sellers(name,rating))').eq('id', id).maybeSingle();
  const prod = Array.isArray(p) ? p[0] : p;
  if (!prod) return gate(root, 'Товар не найден', '<a href="#catalog" class="underline">В каталог</a>');
  const offers = [...(prod.offers ?? [])].sort((a, b) => a.price - b.price), best = offers[0];
  const top = root.querySelector('main') ?? root;
  const crumb = $$(root, 'nav span').filter((s) => s.textContent.trim() !== '/').pop(); if (crumb) crumb.textContent = prod.name;
  const h1 = root.querySelector('h1'); if (h1) h1.textContent = prod.name;
  const im = top.querySelector('img'); if (im) { im.src = img(prod.image); im.alt = prod.name; }
  $$(top, 'button img').forEach((x) => x.closest('div')?.remove());
  leaves(root).find((n) => /^Объём памяти/.test(n.textContent.trim()))?.parentElement.remove();
  for (const n of leaves(top)) {
    const t = n.textContent.trim();
    if (/^Код товара/.test(t)) prod.sku ? (n.textContent = `Код товара: ${prod.sku}`) : n.remove();
    else if (/^\d(\.\d)?$/.test(t)) n.textContent = Number(prod.rating || 0).toFixed(1);
    else if (/\d[\d\s]*\s*отзыв/.test(t) && !/^Отзывы/.test(t)) { n.textContent = t.replace(/\d+(?:\s\d{3})*(?=\s*отзыв)/, prod.reviews_count || 0); if (n.tagName === 'A') n.href = `#/reviews?p=${prod.id}`; }
    else if (PRICE.test(t)) n.textContent = best ? `${fmt(best.price)} ₸` : 'Нет в наличии';
    else if (/×\s*\d+\s*мес/.test(t)) n.textContent = best ? `${fmt(best.price / 12)} ₸ × 12 мес` : '—';
    else if (/^Доставка (завтра|сегодня)/.test(t) && best?.delivery_label) n.textContent = best.delivery_label;
  }
  const pick = $$(top, 'button').find((b) => /Выбрать продавца/.test(b.textContent));
  if (pick) { const cmp = pick.cloneNode(true); cmp.className = 'inline-flex items-center justify-center px-gutter-lg py-gutter-md rounded border border-outline-variant font-label text-label-lg text-on-surface'; cmp.innerHTML = '<span>Добавить в сравнение</span>'; cmp.onclick = (e) => { e.preventDefault(); compareToggle(prod.id); }; pick.after(cmp); }
  if (pick) pick.onclick = () => $$(root, 'button').find((x) => /^Выбрать$/.test(x.textContent.trim()))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  leaves(root).forEach((b) => {
    const t = b.textContent.trim();
    if (/^Продавцы \(\d+\)/.test(t)) b.textContent = `Продавцы (${offers.length})`;
    else if (/^Отзывы \(\d+\)/.test(t)) { b.textContent = `Отзывы (${prod.reviews_count || 0})`; b.onclick = () => (location.hash = `#/reviews?p=${prod.id}`); }
  });
  const hasPrice = (el) => leaves(el).some((n) => PRICE.test(n.textContent.trim()));
  const rowOf = (btn) => { let el = btn; while (el.parentElement && !hasPrice(el)) el = el.parentElement; return el; };
  const rows = [...new Set($$(root, 'button').filter((x) => /^Выбрать$/.test(x.textContent.trim())).map(rowOf))];
  if (!rows.length) return;
  const rowTpl = rows[0], box = rowTpl.parentElement;
  box.replaceChildren(...(offers.length ? offers.map((o) => {
    const r = rowTpl.cloneNode(true); let named = false, shown = false;
    for (const n of L(r).filter((x) => x.tagName !== 'BUTTON' && !/^Выбрать$/.test(x.textContent.trim()))) {
      const t = n.textContent.trim();
      if (PRICE.test(t)) n.textContent = `${fmt(o.price)} ₸`;
      else if (/×\s*\d+\s*мес/.test(t)) n.textContent = `${fmt(o.price / 12)} ₸ × 12 мес`;
      else if (/^\d(\.\d)?\s*(\(|$)/.test(t)) n.textContent = Number(o.sellers?.rating ?? 5).toFixed(1);
      else if (/Постамат|Самовывоз|Доставка|Курьер/.test(t)) { if (shown) n.remove(); else { n.textContent = o.delivery_label ?? ''; shown = true; } }
      else if (!named) { n.textContent = o.sellers?.name ?? 'Продавец'; named = true; n.style.cursor = 'pointer'; n.onclick = () => (location.hash = `#/storefront?id=${o.seller_id}`); }
    }
    const b = r.querySelector('button'); if (b) Object.assign(b.dataset, { offer: o.id, pid: prod.id });
    return r;
  }) : [empty('Пока нет предложений от продавцов')]));
}

// ---------- Чат поддержки ----------
export async function hydrateChat(root) {
  const user = await getUser(); if (!user) return gate(root, 'Войдите, чтобы написать в поддержку');
  const [{ data: th }, { data: ord }] = await Promise.all([
    supabase.from('support_threads').select('id').order('created_at', { ascending: false }).limit(1),
    supabase.from('orders').select('id,status,order_items(name,price,qty,products(image))').order('id', { ascending: false }).limit(1)
  ]);
  let thread = th?.[0]?.id;
  const { data: msgs } = thread ? await supabase.from('support_messages').select('*').eq('thread_id', thread).order('created_at') : { data: [] };
  const h1 = root.querySelector('h1'); if (h1) h1.textContent = 'Служба поддержки';
  const st = h1?.nextElementSibling; if (st) st.textContent = 'Ответим в рабочее время';
  const o = ord?.[0], it = o?.order_items?.[0];
  for (const n of leaves(root).filter((x) => /^№ SM-\d+$/.test(x.textContent.trim()))) o ? (n.textContent = `№ SM-${o.id}`) : n.remove();
  const side = $$(root, 'aside section').find((s) => /Заказ в работе/.test(s.textContent));
  if (side) { if (!it) side.remove(); else {
    const l = L(side).filter((n) => n.tagName !== 'A'); const im = side.querySelector('img'); if (im) im.src = img(it.products?.image);
    for (const n of l) { const t = n.textContent.trim(); if (/^Apple|^Смартфон|iPhone/.test(t)) n.textContent = it.name; else if (/₸/.test(t)) n.textContent = `${fmt(it.price * it.qty)} ₸`; else if (/^В постамате|^Новый|^Оплачен/.test(t)) n.textContent = { new: 'Новый', paid: 'Оплачен', shipped: 'В пути', delivered: 'Доставлен' }[o.status] ?? o.status; }
  } }
  const bubbles = $$(root, 'div').filter((d) => d.querySelector(':scope > p') && d.querySelector(':scope > span'));
  const date = $$(root, 'div').find((d) => /^Сегодня/.test(d.textContent.trim()) && !d.querySelector('p'));
  const list = date?.parentElement; if (!list || !bubbles.length) return;
  const top = (el) => [...list.children].find((c) => c.contains(el));
  const tplA = top(bubbles[0]), tplU = top(bubbles[1] ?? bubbles[0]);
  const mk = (m) => {
    const c = (m.from_agent ? tplA : tplU).cloneNode(true);
    $$(c, 'p').forEach((x, i) => (i ? x.remove() : (x.textContent = m.body)));
    $$(c, 'p ~ div, button').forEach((x) => x.remove());
    const t = $$(c, 'span').pop(); if (t) t.textContent = hhmm(m.created_at); return c;
  };
  const chips = [...list.children].find((c) => c.querySelector('button') && !c.querySelector('p'));
  const anchor = chips ?? null;
  const draw = (arr) => {
    [...list.children].filter((c) => c !== date && c !== chips).forEach((c) => c.remove());
    if (date) { date.hidden = !arr.length; if (arr.length) date.textContent = `Сегодня, ${hhmm(arr[0].created_at)}`; }
    if (!arr.length) { const e = empty('Напишите вопрос: мы сохраним его и ответим в рабочее время'); anchor ? list.insertBefore(e, anchor) : list.appendChild(e); }
    arr.forEach((m) => list.insertBefore(mk(m), anchor));
    list.scrollTop = list.scrollHeight;
  };
  let all = msgs ?? []; draw(all);
  $$(chips ?? root, 'button').forEach((b) => (b.onclick = (e) => { e.preventDefault(); const i = root.querySelector('form input'); i.value = b.textContent.trim(); i.focus(); }));
  const inp = root.querySelector('form input, footer input, input[placeholder*="апиш"]'); if (!inp) return;
  const form = inp.closest('form');
  const send = async () => {
    const body = inp.value.trim(); if (!body) return;
    if (!thread) { const { data, error } = await supabase.from('support_threads').insert({ user_id: user.id, subject: body.slice(0, 60) }).select('id').single(); if (error) return toast('Не удалось отправить'); thread = data.id; }
    const { data, error } = await supabase.from('support_messages').insert({ thread_id: thread, author_id: user.id, body }).select().single();
    if (error) return toast('Не удалось отправить'); inp.value = ''; all = [...all, data]; draw(all);
  };
  if (form) form.onsubmit = (e) => { e.preventDefault(); send(); };
  else inp.onkeydown = (e) => { if (e.key === 'Enter') send(); };
  $$(root, 'button').filter((x) => /^send$|Отправить/.test(x.textContent.trim())).forEach((x) => (x.onclick = (e) => { e.preventDefault(); send(); }));
}

// ---------- Помощь (FAQ из таблицы faq) ----------
export async function hydrateHelp(root) {
  const { data, error } = await supabase.from('faq').select('*').order('sort'); if (error || !data?.length) return;
  const secs = $$(root, 'main section').filter((s) => s.querySelector('details')); if (!secs.length) return;
  const tpl = secs[0], dT = tpl.querySelector('details');
  const topics = [...new Set(data.map((f) => f.topic))];
  const fillD = (f, open) => { const d = dT.cloneNode(true); d.open = open; L(d.querySelector('summary'))[0].textContent = f.question; d.querySelector('p').textContent = f.answer; d.dataset.topic = f.topic; return d; };
  secs.slice(1).forEach((s) => s.remove());
  if (tpl.querySelector('h2')) {
    tpl.replaceWith(...topics.map((tp) => {
      const s = tpl.cloneNode(true); s.querySelector('h2').textContent = tp; s.dataset.topic = tp;
      s.querySelector('details').parentElement.replaceChildren(...data.filter((f) => f.topic === tp).map((f, i) => fillD(f, i === 0)));
      return s;
    }));
  } else dT.parentElement.replaceChildren(...data.map((f, i) => fillD(f, i === 0)));
  const chips = $$(root, 'button').filter((b) => /^(Все темы|Доставка|Рассрочка|Возврат)/.test(b.textContent.trim()));
  if (chips.length) {
    const on = chips[0].className, off = (chips[1] ?? chips[0]).className, row = chips[0].parentElement;
    const mkc = (label) => { const b = chips[0].cloneNode(true); b.textContent = label; b.className = label === 'Все темы' ? on : off; return b; };
    row.replaceChildren(...['Все темы', ...topics].map(mkc));
    row.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const all = b.textContent === 'Все темы';
      [...row.children].forEach((c) => (c.className = c === b ? on : off)); $$(root, 'main section[data-topic]').forEach((s) => (s.hidden = !all && s.dataset.topic !== b.textContent)); $$(root, 'details[data-topic]').forEach((d) => (d.hidden = !all && d.dataset.topic !== b.textContent)); };
  }
  const q = root.querySelector('form input'); const f = root.querySelector('form');
  if (f) f.onsubmit = (e) => e.preventDefault();
  if (q) q.oninput = () => $$(root, 'details').forEach((d) => (d.hidden = !d.textContent.toLowerCase().includes(q.value.toLowerCase())));
}
