import { supabase, getUser } from './supabase.js';
import { fmt, PRICE, img, leaves, $$, empty, gate, toast, modal, esc, param, L } from './ui.js';
import { fillCard, productGrids } from './data.js';

const rub = (n) => `${fmt(n)} ₸`;
const dmy = (d) => new Date(d).toLocaleDateString('ru-RU');
const one = (d) => (Array.isArray(d) ? d[0] : d);
const MN = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const reload = () => window.dispatchEvent(new Event('hashchange'));
const plural = (n, f) => { const a = Math.abs(n) % 100, d = a % 10; return `${n} ${a > 10 && a < 20 ? f[2] : d === 1 ? f[0] : d >= 2 && d <= 4 ? f[1] : f[2]}`; };
const phoneFmt = (p) => { const d = String(p ?? '').replace(/\D/g, '').slice(-10); return d.length === 10 ? `+7 ${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 8)} ${d.slice(8)}` : (p ? `+${p}` : '—'); };
const dateRu = (d) => new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
const NOCONN = 'Оплата подключается вместе с платёжным провайдером';

// ---------- Уведомления и акции (настройки) ----------
const NK = [[/Прибытие/i, 'arrival'], [/хранен/i, 'storage'], [/Статус|курьер/i, 'status'], [/Скидки на избранное|Снижение цены/i, 'price_drop'], [/распродаж/i, 'sales'], [/Письма|рассылк/i, 'weekly']];
export async function hydrateNotifications(root) {
  const user = await getUser(); if (!user) return gate(root, 'Войдите, чтобы настроить уведомления');
  const { data } = await supabase.from('profiles').select('notif_prefs,email,phone').eq('id', user.id).limit(1); const p = one(data) ?? {};
  const sw = $$(root, 'button[role="switch"]'); if (!sw.length) return;
  const ON = sw[0].className, OFF = ON.replace('bg-gradient-to-r from-primary to-secondary', 'bg-outline-variant').replace('justify-end', 'justify-start');
  const prefs = { arrival: true, status: true, storage: true, price_drop: true, sales: true, weekly: false, ...(p.notif_prefs ?? {}) };
  const keyOf = (b) => NK.find(([re]) => re.test(b.closest('div')?.parentElement?.textContent ?? b.getAttribute('aria-label') ?? ''))?.[1];
  const paint = (b, k) => { const on = !!prefs[k]; b.className = on ? ON : OFF; b.setAttribute('aria-checked', on); };
  sw.forEach((b) => { const k = keyOf(b) ?? NK.find(([re]) => re.test(b.getAttribute('aria-label') ?? ''))?.[1]; if (!k) return; paint(b, k); b.onclick = (e) => { e.preventDefault(); prefs[k] = !prefs[k]; paint(b, k); }; });
  let email = p.email ?? '';
  const chan = () => leaves(root).find((n) => /Email:/.test(n.textContent));
  const drawChan = () => { const n = chan(); if (n) { n.textContent = `SMS: ${phoneFmt(p.phone)} • Email: ${email || 'не указан'}`; return; }
    const ph = leaves(root).find((x) => /^\+7 \(\d{3}\)/.test(x.textContent.trim())), em = leaves(root).find((x) => /@|^Email не указан$/.test(x.textContent.trim())); if (ph) ph.textContent = phoneFmt(p.phone); if (em) em.textContent = email || 'Email не указан'; }; drawChan();
  const change = $$(root, 'button').find((b) => /^Изменить$/.test(b.textContent.trim()));
  if (change) change.onclick = async (e) => { e.preventDefault(); const v = await modal('Email для уведомлений', [{ name: 'email', label: 'Адрес электронной почты', value: email, max: 80, mode: 'email' }]); if (!v) return;
    const { error } = await supabase.from('profiles').update({ email: v.email.trim() || null }).eq('id', user.id); error ? toast('Проверьте адрес почты') : ((email = v.email.trim()), drawChan(), toast('Email сохранён')); };
  const save = $$(root, 'button').find((b) => /^Сохранить/.test(b.textContent.trim()));
  if (save) save.onclick = async (e) => { e.preventDefault(); const { error } = await supabase.from('profiles').update({ notif_prefs: prefs }).eq('id', user.id); error ? toast('Не удалось сохранить') : toast('Настройки сохранены'); };
}

// ---------- История бонусов ----------
const ICON = (t) => (t.amount < 0 ? 'shopping_bag' : /подароч/i.test(t.reason) ? 'card_giftcard' : /отзыв/i.test(t.reason) ? 'rate_review' : 'bolt');
export async function hydrateBonusHistory(root) {
  const user = await getUser(); if (!user) return gate(root, 'Войдите, чтобы увидеть бонусы');
  const [{ data: pf }, { data: tx }] = await Promise.all([supabase.from('profiles').select('bonus_balance').eq('id', user.id).limit(1), supabase.from('bonus_transactions').select('*').order('created_at', { ascending: false })]);
  const bal = one(pf)?.bonus_balance ?? 0, all = tx ?? [];
  for (const n of leaves(root)) { const t = n.textContent.trim();
    if (/^[\d\s]+₸$/.test(t) && !n.closest('section')?.querySelector('.material-symbols-outlined')) n.textContent = rub(bal);
    else if (/^1 бонус|^Ожидает|Ожидается к начислению/.test(t)) n.textContent = /^1 бонус/.test(t) ? '1 бонус = 1 ₸' : '1 бонус = 1 ₸'; }
  const sec = $$(root, 'main section').find((s) => s.children.length && [...s.children].every((c) => /[+\-−]\s?[\d\s]+₸/.test(c.textContent)));
  if (!sec) return;
  const rows = [...sec.children], pos = rows.find((r) => /\+\s?[\d\s]+₸/.test(L(r).pop()?.textContent ?? '')) ?? rows[0], neg = rows.find((r) => /[−-]\s?[\d\s]+₸/.test(L(r).pop()?.textContent ?? '')) ?? pos;
  const st = { kind: 'all', period: 'all' }, now = new Date();
  const inP = (d) => st.period === 'month' ? new Date(d).getMonth() === now.getMonth() && new Date(d).getFullYear() === now.getFullYear() : st.period === '3m' ? Date.now() - +new Date(d) < 92 * 864e5 : true;
  const draw = () => { const list = all.filter((t) => inP(t.created_at) && (st.kind === 'all' || (st.kind === 'in' ? t.amount > 0 : t.amount < 0)));
    sec.replaceChildren(...(list.length ? list.map((t) => { const r = (t.amount >= 0 ? pos : neg).cloneNode(true), l = L(r), ic = r.querySelector('.material-symbols-outlined'); if (ic) ic.textContent = ICON(t);
      l[0].textContent = t.reason; l[1].textContent = `${dmy(t.created_at)}${t.order_id ? ` • Заказ № SM-${t.order_id}` : ''}`; l[2].textContent = `${t.amount >= 0 ? '+' : '−'} ${rub(Math.abs(t.amount))}`; return r; }) : [empty('Операций за этот период нет')])); };
  const K = { 'Все операции': 'all', 'Все': 'all', 'Начисления': 'in', 'Списания': 'out' };
  const btns = $$(root, 'button').filter((b) => K[b.textContent.trim()] || /^Ожидаются$/.test(b.textContent.trim())); btns.filter((b) => /^Ожидаются$/.test(b.textContent.trim())).forEach((b) => b.remove());
  const on = btns[0]?.className, off = btns[1]?.className;
  btns.filter((b) => b.isConnected).forEach((b) => (b.onclick = () => { st.kind = K[b.textContent.trim()]; btns.forEach((x) => x.isConnected && (x.className = x === b ? on : off)); draw(); }));
  const sel = root.querySelector('select'); if (sel) { sel.options[0].textContent = `${MN[now.getMonth()]} ${now.getFullYear()}`; sel.onchange = () => { st.period = ['month', '3m', 'all'][sel.selectedIndex]; draw(); }; st.period = 'month'; }
  draw();
}

// ---------- График рассрочки ----------
export async function hydrateInstallments(root) {
  const user = await getUser(); if (!user) return gate(root, 'Войдите, чтобы увидеть график платежей');
  const { data, error } = await supabase.from('installments').select('*,orders!inner(id,user_id,order_items(name,products(image)))').eq('orders.user_id', user.id).order('seq'); if (error) return;
  const by = {}; (data ?? []).forEach((r) => (by[r.order_id] ??= []).push(r));
  const cts = Object.values(by).map((rows) => ({ rows, o: rows[0].orders, months: rows[0].months, name: rows[0].orders.order_items?.[0]?.name ?? 'Заказ', image: rows[0].orders.order_items?.[0]?.products?.image })).filter((c) => c.rows.some((r) => !r.paid));
  if (!cts.length) return gate(root, 'Активных рассрочек пока нет', '<a href="#catalog" class="underline">Перейти в каталог</a>');
  const unpaid = (c) => c.rows.filter((r) => !r.paid), next = (c) => unpaid(c)[0];
  const date0 = [...cts.map((c) => next(c).due_date)].sort()[0], due = cts.filter((c) => next(c).due_date === date0).reduce((s, c) => s + next(c).monthly, 0);
  const debt = cts.reduce((s, c) => s + unpaid(c).reduce((a, r) => a + r.monthly, 0), 0);
  const secs = $$(root, 'main section'), k = leaves(secs[0]).filter((x) => x.textContent.trim() && x.tagName !== 'BUTTON');
  k[0].textContent = `БЛИЖАЙШИЙ ПЛАТЁЖ ДО ${dmy(date0)}`; k[1].textContent = rub(due); k[2].textContent = `${plural(cts.length, ['активная рассрочка', 'активные рассрочки', 'активных рассрочек'])} • ${/^Общий/.test(k[2].textContent) ? 'Общий остаток задолженности' : 'Остаток'}: ${rub(debt)}`;
  const pay = secs[0].querySelector('button'); pay.textContent = `Оплатить ${rub(due)}`; pay.onclick = () => toast(NOCONN);
  const cardsBox = secs[1], cards = $$(cardsBox, ':scope button, :scope > div > button'), tpl = cards[0], box = tpl.parentElement;
  const mk = (c) => { const a = tpl.cloneNode(true), paid = c.rows.filter((r) => r.paid), left = unpaid(c).reduce((s, r) => s + r.monthly, 0), im = a.querySelector('img'); if (im) { im.src = img(c.image); im.alt = c.name; }
    for (const n of leaves(a)) { const t = n.textContent.trim();
      if (/^0-0-\d+$/.test(t)) n.textContent = `0-0-${c.months}`; else if (/^(Договор № )?RS-/.test(t)) n.textContent = `${/^Договор/.test(t) ? 'Договор № ' : ''}RS-${c.o.id}`;
      else if (/из \d+ мес/.test(t)) n.textContent = /^Оплачено/.test(t) ? `Оплачено ${paid.length} из ${c.months} мес (${rub(paid.reduce((s, r) => s + r.monthly, 0))})` : `${paid.length} из ${c.months} мес`;
      else if (/^(Осталось|Остаток):/.test(t)) n.textContent = `${/^Осталось/.test(t) ? 'Осталось' : 'Остаток'}: ${rub(left)}`; else if (PRICE.test(t) || /₸\/мес$/.test(t)) n.textContent = `${rub(c.rows[0].monthly)}${/\/мес/.test(t) ? '/мес' : ''}`;
      else if (n.tagName === 'SPAN' && t.length > 6 && !/^Договор|^RS-/.test(t)) n.textContent = c.name; }
    const bar = a.querySelector('div > div > div:only-child'); if (bar) bar.style.width = `${Math.round(paid.length * 100 / c.months)}%`; return a; };
  const els = cts.map(mk); box.replaceChildren(...els);
  const titleEl = root.querySelector('#schedule-title, [id$="schedule-title"]'), subEl = root.querySelector('#schedule-subtitle, [id$="schedule-subtitle"]');
  const plans = $$(root, '[id^="plan-"],[id*="schedule-list"],[id*="m-plan"]'), table = root.querySelector('table'), planBox = table?.closest('[id]') ?? plans[0];
  plans.filter((p) => p !== planBox).forEach((p) => p.remove());
  const show = (i) => { const c = cts[i], n = next(c); els.forEach((e, j) => e.classList.toggle('ring-2', j === i));
    if (titleEl) titleEl.textContent = /^Платежи/.test(titleEl.textContent) ? `Платежи • ${c.name}` : `График платежей — ${c.name} (0-0-${c.months})`; if (subEl) subEl.textContent = `Ежемесячное списание ${new Date(c.rows[0].due_date).getDate()}-го числа • Без переплат и комиссий (0%)`;
    const tb = planBox.querySelector('tbody');
    if (tb) { const T = {}; [...tb.rows].forEach((r) => (T[leaves(r.cells[5]).pop()?.textContent.trim()] ??= r));
      tb.replaceChildren(...c.rows.map((r) => { const st = r.paid ? 'Оплачен' : r === n ? 'Ближайший' : 'Предстоящий', row = (T[st] ?? tb.rows[0]).cloneNode(true), cs = row.cells, set = (x, v) => { const l = leaves(x); (l[0] ?? x).textContent = v; };
        set(cs[0], `${r.seq} / ${c.months}`); set(cs[1], dmy(r.due_date)); set(cs[2], rub(r.monthly)); set(cs[3], '0 ₸'); set(cs[4], rub(r.monthly)); set(cs[5], st); return row; })); }
    else { const list = planBox.children.length > 1 ? planBox : planBox.parentElement; const rows = [...list.children].filter((x) => /\d{2}\.\d{2}/.test(x.textContent)), T = {}; rows.forEach((x) => (T[L(x).pop()?.textContent.trim()] ??= x)); const rt = rows[0];
      if (rt) rt.parentElement.replaceChildren(...c.rows.map((r) => { const st = r.paid ? 'Оплачен' : r === n ? 'Ближайший' : 'Предстоящий', e = (T[st] ?? rt).cloneNode(true), l = L(e); l[0].textContent = `${dmy(r.due_date)} • ${r.seq} из ${c.months}`; l[1].textContent = 'Переплата 0 ₸'; l[2].textContent = rub(r.monthly); l[3].textContent = st; return e; })); } };
  els.forEach((e, i) => (e.onclick = (ev) => { ev.preventDefault(); show(i); })); show(0);
  $$(root, 'button').filter((b) => /Погасить досрочно/.test(b.textContent)).forEach((b) => (b.onclick = () => toast(NOCONN)));
}

// ---------- Подарочная карта ----------
export async function hydrateGift(root) {
  const user = await getUser(); if (!user) return gate(root, 'Войдите, чтобы оформить подарочную карту');
  const NOM = [10000, 25000, 50000, 100000], nb = $$(root, 'button').filter((b) => NOM.includes(Number(b.textContent.replace(/\D/g, ''))) && /₸/.test(b.textContent));
  const f = (id) => root.querySelector(`#${id},#${id}-mobile`), name = f('gift-name'), phone = f('gift-phone'), msg = f('gift-msg');
  const on = (nb.find((b) => /^50 ?000/.test(b.textContent.replace(/\u00a0/g, ' ').trim())) ?? nb[0]).className, off = (nb.find((b) => /^10 ?000/.test(b.textContent.replace(/\u00a0/g, ' ').trim())) ?? nb[1]).className;
  let nominal = 50000, sendAt = null;
  [name, phone, msg].forEach((e) => { if (e) e.value = ''; }); if (name) name.placeholder = 'Имя получателя'; if (phone) phone.placeholder = '+7 7XX XXX XX XX'; if (msg) msg.placeholder = 'Текст поздравления';
  const draw = () => { nb.forEach((b) => (b.className = Number(b.textContent.replace(/\D/g, '')) === nominal ? on : off));
    const who = name?.value.trim() || phone?.value.trim() || 'получателя', m = msg?.value.trim();
    for (const n of leaves(root)) { const t = n.textContent.trim();
      if (/^[\d\s]+₸$/.test(t) && !nb.some((b) => b === n || b.contains(n))) n.textContent = rub(nominal); else if (/^\+\s*[\d\s]+₸$/.test(t)) n.textContent = `+ ${rub(Math.round(nominal / 100))}`;
      else if (/^Для /.test(t)) n.textContent = `Для ${who}${m ? ` • «${m}»` : ''}`; else if (/^Оформить • /.test(t)) n.textContent = `Оформить • ${rub(nominal)}`; } };
  nb.forEach((b) => (b.onclick = (e) => { e.preventDefault(); nominal = Number(b.textContent.replace(/\D/g, '')); draw(); })); [name, phone, msg].forEach((e) => e?.addEventListener('input', draw)); draw();
  $$(root, 'input[name="gift-time"]').forEach((r, i) => { r.onchange = async () => { if (i === 0) return (sendAt = null); const v = await modal('Дата отправки', [{ name: 'd', label: 'ДД.ММ.ГГГГ', required: true, max: 10 }]); const m = v?.d.match(/^(\d{2})\.(\d{2})\.(\d{4})$/); if (!m) { sendAt = null; r.form?.querySelectorAll('input[name="gift-time"]')[0].click(); return; } sendAt = `${m[3]}-${m[2]}-${m[1]}`; }; });
  const btn = $$(root, 'button').find((b) => /^Оформить/.test(b.textContent.trim()) && !nb.includes(b)); $$(root, 'form').forEach((fm) => fm.addEventListener('submit', (e) => e.preventDefault()));
  if (btn) btn.onclick = async (e) => { e.preventDefault(); const p = phone?.value.trim() ?? '', nm = name?.value.trim() || 'Получатель';
    if (p.replace(/\D/g, '').length < 10) return toast('Введите телефон получателя'); if (name && nm.length < 2) return toast('Введите имя получателя');
    const { error } = await supabase.rpc('order_gift_card', { p_nominal: nominal, p_name: nm, p_phone: p, p_message: msg?.value.trim() ?? '', p_send: sendAt });
    error ? toast('Не удалось оформить карту') : toast(`Заявка создана. ${NOCONN}`); };
}

// ---------- Сравнение товаров ----------
const CSEL = 'product_id,products(id,name,image,brand,sku,specs,rating,reviews_count,offers(price,delivery_label,seller_id))';
export async function hydrateCompare(root) {
  const user = await getUser(); if (!user) return gate(root, 'Войдите, чтобы сравнивать товары');
  const { data, error } = await supabase.from('compare_items').select(CSEL); if (error) return;
  const ps = (data ?? []).map((r) => r.products).filter(Boolean);
  if (!ps.length) return gate(root, 'Список сравнения пуст. Добавьте товары на странице товара', '<a href="#catalog" class="underline">В каталог</a>');
  const best = (p) => [...(p.offers ?? [])].sort((a, b) => a.price - b.price)[0], mob = !!root.querySelector('main article h2');
  const h1 = root.querySelector('h1'); if (h1) h1.textContent = `Сравнение товаров (${ps.length})`;
  const brands = [...new Set(ps.map((p) => p.brand).filter(Boolean))]; const chip = leaves(root).find((n) => /^Гаджеты/.test(n.textContent.trim())); if (chip) brands.length === 1 ? (chip.textContent = brands[0]) : chip.remove();
  const rowsDef = [['Бренд', (p) => p.brand], ['Артикул', (p) => p.sku], ['Цена', (p) => (best(p) ? rub(best(p).price) : '—')], ['Рассрочка', (p) => (best(p) ? `${rub(best(p).price / 12)} × 12 мес` : '—')], ['Рейтинг', (p) => (p.reviews_count ? `${Number(p.rating).toFixed(1)} (${p.reviews_count})` : 'Нет отзывов')], ['Доставка', (p) => best(p)?.delivery_label], ['Предложений', (p) => (p.offers ?? []).length]];
  [...new Set(ps.flatMap((p) => Object.keys(p.specs ?? {})))].forEach((k) => rowsDef.push([k, (p) => p.specs?.[k]]));
  const cart = (b, p) => { b.dataset.pid = p.id; };
  const del = async (id) => { await supabase.from('compare_items').delete().match({ user_id: user.id, product_id: id }); reload(); };
  let box, rowsBox;
  if (!mob) {
    const lab = leaves(root).find((n) => /^Сравниваемые модели/.test(n.textContent.trim())), head = lab.parentElement.parentElement, cols = [...head.children].slice(1), tpl = cols[0]; cols.slice(1).forEach((c) => c.remove());
    head.replaceChildren(head.children[0], ...ps.map((p) => { const c = tpl.cloneNode(true), im = c.querySelector('img'); im.src = img(p.image); im.alt = p.name; c.querySelector('h2').textContent = p.name; const b = best(p);
      for (const n of leaves(c)) { const t = n.textContent.trim(); if (/^\d\.\d \(/.test(t)) n.textContent = p.reviews_count ? `${Number(p.rating).toFixed(1)} (${p.reviews_count})` : 'Нет отзывов'; else if (PRICE.test(t)) n.textContent = b ? rub(b.price) : '—'; else if (/×\s*\d+\s*мес/.test(t)) n.textContent = b ? `${rub(b.price / 12)} × 12 мес` : ''; }
      c.querySelector('button .material-symbols-outlined')?.closest('button')?.addEventListener('click', () => del(p.id)); const buy = $$(c, 'button').find((x) => /В корзину/.test(x.textContent)); if (buy) cart(buy, p); return c; }));
    head.style.gridTemplateColumns = `repeat(${ps.length + 1}, minmax(0, 1fr))`; rowsBox = head.nextElementSibling;
  } else {
    const arts = $$(root, 'main article'), tpl = arts[0], bx = tpl.parentElement; bx.replaceChildren(...ps.map((p) => { const c = tpl.cloneNode(true), b = best(p); c.querySelector('img').src = img(p.image); c.querySelector('h2').textContent = p.name;
      leaves(c).filter((n) => PRICE.test(n.textContent.trim())).forEach((n) => (n.textContent = b ? rub(b.price) : '—')); const buy = $$(c, 'button').find((x) => /В корзину/.test(x.textContent)); if (buy) cart(buy, p); return c; }));
    rowsBox = $$(root, 'main section').find((s) => /Процессор|Дисплей|Память|Доставка/.test(s.textContent)); }
  const rtpl = rowsBox.children[0];
  rowsBox.replaceChildren(...rowsDef.map(([label, get]) => { const r = rtpl.cloneNode(true), vals = ps.map((p) => get(p)).map((v) => (v === undefined || v === null || v === '' ? '—' : String(v)));
    if (!mob) { const cells = [...r.children], vt = cells[1]; cells[0].textContent = label; cells.slice(1).forEach((x) => x.remove()); vals.forEach((v) => { const d = vt.cloneNode(true); d.textContent = v; r.appendChild(d); }); r.style.gridTemplateColumns = `repeat(${ps.length + 1}, minmax(0, 1fr))`; }
    else { r.querySelector('span').textContent = label; const inner = r.querySelector('div'), st = inner.children[0]; inner.replaceChildren(...vals.map((v) => { const s = st.cloneNode(true); s.textContent = v; return s; })); }
    r.dataset.same = new Set(vals).size === 1 ? '1' : '0'; return r; }));
  const only = root.querySelector('label input[type=checkbox]'), apply = () => [...rowsBox.children].forEach((r) => (r.hidden = !!only?.checked && r.dataset.same === '1')); if (only) { only.onchange = apply; apply(); }
  const clr = $$(root, 'button').find((b) => /Очистить список/.test(b.textContent)); if (clr) clr.onclick = async () => { await supabase.from('compare_items').delete().eq('user_id', user.id); reload(); };
}
export async function compareToggle(productId) {
  const user = await getUser(); if (!user) { toast('Войдите, чтобы сравнивать товары'); location.hash = '#/login'; return; }
  const { data } = await supabase.from('compare_items').select('product_id'); const has = (data ?? []).some((r) => r.product_id === productId);
  if (!has && (data ?? []).length >= 4) return toast('Можно сравнивать не больше 4 товаров');
  const { error } = has ? await supabase.from('compare_items').delete().match({ user_id: user.id, product_id: productId }) : await supabase.from('compare_items').insert({ user_id: user.id, product_id: productId });
  error ? toast('Не удалось изменить список') : toast(has ? 'Убрано из сравнения' : 'Добавлено в сравнение');
}

// ---------- Витрина продавца ----------
export async function hydrateStorefront(root) {
  let id = param('id'); if (!id) id = one((await supabase.from('sellers').select('id').order('created_at').limit(1)).data)?.id;
  if (!id) return gate(root, 'Продавцов пока нет', '<a href="#catalog" class="underline">В каталог</a>');
  const user = await getUser();
  const setNext = (n, t) => { if (n?.nextElementSibling) n.nextElementSibling.textContent = t; };
  const [{ data: sd }, { data: of }, { data: rv }, { data: pr }, { data: fl }] = await Promise.all([
    supabase.from('sellers').select('id,name,description,created_at,delivery_tariffs,pickup_points').eq('id', id).limit(1),
    supabase.from('offers').select('price,old_price,stock,products(id,name,image,rating,reviews_count,categories(name))').eq('seller_id', id),
    supabase.from('reviews').select('rating,pros,cons,body,author_name,created_at,products!inner(name,offers!inner(seller_id))').eq('products.offers.seller_id', id).eq('status', 'published').order('created_at', { ascending: false }),
    supabase.rpc('store_promos', { p_seller: id }), user ? supabase.from('store_follows').select('seller_id').eq('seller_id', id) : Promise.resolve({ data: [] })]);
  const S = one(sd); if (!S) return gate(root, 'Магазин не найден', '<a href="#catalog" class="underline">В каталог</a>');
  const offers = of ?? [], revs = rv ?? [], avg = revs.length ? revs.reduce((s, r) => s + r.rating, 0) / revs.length : 0, T = Array.isArray(S.delivery_tariffs) ? {} : (S.delivery_tariffs ?? {}), pts = (S.pickup_points ?? []).filter((x) => x.active !== false);
  const h1 = root.querySelector('h1'); h1.textContent = S.name; const crumb = $$(root, 'nav span').filter((s) => s.textContent.trim() !== '/').pop(); if (crumb) crumb.textContent = S.name;
  const ini = h1.closest('section')?.querySelector('div > div > span'); if (ini && ini.textContent.trim().length <= 3) ini.textContent = S.name.replace(/[^A-Za-zА-Яа-я0-9 ]/g, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  leaves(root).filter((n) => /^Проверен(ный продавец)?$/.test(n.textContent.trim())).forEach((n) => n.closest('span')?.parentElement && n.parentElement.remove());
  const desc = h1.closest('div')?.parentElement?.querySelector('p'); if (desc) S.description ? (desc.textContent = S.description) : desc.remove();
  for (const n of leaves(root)) { const t = n.textContent.trim();
    if (/^\d\.\d$/.test(t) && n.previousElementSibling?.textContent.trim() === 'star') n.textContent = revs.length ? avg.toFixed(1) : '—';
    else if (/^\d\.\d \(\d+\)$/.test(t)) n.textContent = `${revs.length ? avg.toFixed(1) : '—'} (${revs.length})`;
    else if (/^\(\d+ отзыв/.test(t)) n.textContent = `(${plural(revs.length, ['отзыв', 'отзыва', 'отзывов'])})`;
    else if (/вовремя/.test(t)) n.closest('div')?.remove();
    else if (/^На площадке с/.test(t)) n.textContent = `На площадке с ${new Date(S.created_at).getFullYear()} года`;
    else if (/товаров в наличии/.test(t)) n.textContent = `${plural(offers.filter((o) => o.stock > 0).length, ['товар', 'товара', 'товаров'])} в наличии`; }
  const dl = leaves(root).find((n) => /^Доставка завтра|^Курьер/.test(n.textContent.trim()));
  if (dl) { const card = dl.closest('div')?.parentElement; if (T.courier?.on) { dl.textContent = `Курьер: ${rub(T.courier.base)}`; setNext(dl, T.courier.free ? `Бесплатно при заказе от ${rub(T.courier.free)}` : 'Стоимость уточняется'); } else card?.remove(); }
  const pk = leaves(root).find((n) => /пункта? самовывоза|пунктов самовывоза/.test(n.textContent)); if (pk) { if (pts.length) { pk.textContent = `${plural(pts.length, ['пункт самовывоза', 'пункта самовывоза', 'пунктов самовывоза'])}`; setNext(pk, pts.map((p) => p.name).join(' • ')); } else pk.closest('div')?.parentElement?.remove(); }
  const wr = leaves(root).find((n) => /^Официальная гарантия/.test(n.textContent.trim())); if (wr) { wr.textContent = 'Возврат и обмен'; setNext(wr, 'В течение 14 дней'); }
  // акция магазина
  const promo = one(pr), psec = leaves(root).find((n) => /^Акция магазина/.test(n.textContent.trim()))?.closest('section');
  if (psec) { if (!promo) psec.remove(); else { const v = promo.discount_percent ? `${promo.discount_percent}%` : rub(promo.discount_amount ?? 0), ps = L(psec).filter((x) => x.tagName !== 'BUTTON' && !x.closest('button') && !/^Акция магазина$/.test(x.textContent.trim())); const head = `Скидка ${v}${promo.title ? ` — ${promo.title}` : ''}${promo.min_order ? ` от ${rub(promo.min_order)}` : ''}`; ps[0].textContent = ps[0].tagName === 'P' ? `${head} по промокоду продавца` : head; if (ps[1]) promo.ends_at ? (ps[1].textContent = `Действует до ${dmy(promo.ends_at)}`) : ps[1].remove();
    const code = $$(psec, 'button')[0]; if (code) { code.removeAttribute('onclick'); leaves(code).find((x) => !x.classList.contains('material-symbols-outlined')).textContent = promo.code; code.onclick = async () => { try { await navigator.clipboard.writeText(promo.code); toast('Промокод скопирован'); } catch { toast(promo.code); } }; } } }
  // товары и категории
  const grid = productGrids(root)[0];
  if (grid) { const tpl = grid.children[0]; const cards = offers.map((o) => { const p = o.products; const c = fillCard(tpl.cloneNode(true), { id: p.id, name: p.name, image: p.image, rating: p.rating, reviews_count: p.reviews_count, offers: [{ price: o.price, old_price: o.old_price }] }); c.dataset.cat = p.categories?.name ?? 'Прочее'; return c; });
    grid.replaceChildren(...(cards.length ? cards : [empty('Товаров пока нет')]));
    const cats = [...new Set(cards.map((c) => c.dataset.cat))], chips = $$(root, 'button[onclick*="ilter"][onclick*="ategory"]');
    if (chips.length) { const row = chips[0].parentElement, on = chips[0].className, off = (chips[1] ?? chips[0]).className, mkc = (label, n) => { const b = chips[0].cloneNode(true); b.removeAttribute('onclick'); b.textContent = `${label} (${n})`; return b; };
      const defs = [['Все товары', cards.length, null], ...cats.map((cn) => [cn, cards.filter((c) => c.dataset.cat === cn).length, cn])]; const bs = defs.map(([l, n]) => mkc(l, n));
      bs.forEach((b, i) => { b.className = i === 0 ? on : off; b.onclick = () => { bs.forEach((x) => (x.className = x === b ? on : off)); cards.forEach((c) => { c.dataset.cf = defs[i][2] !== null && c.dataset.cat !== defs[i][2] ? '1' : ''; c.hidden = c.dataset.cf === '1' || c.dataset.q === '1'; }); }; }); row.replaceChildren(...bs); } }
  // отзывы о продавце
  const rsec = $$(root, 'section').find((s) => /^Отзывы/.test(s.querySelector('h2')?.textContent ?? ''));
  if (rsec) {
    const h2 = rsec.querySelector('h2'); if (/\(\d+\)/.test(h2.textContent)) h2.textContent = `Отзывы (${revs.length})`;
    const tot = leaves(rsec).find((x) => /\/ 5/.test(x.textContent)); if (tot) tot.textContent = `${revs.length ? avg.toFixed(1) : '—'} / 5 • ${revs.length}`;
    const outer = rsec.children[0].children[0]?.tagName === 'DIV' ? rsec.children[0] : null, list = outer ? outer.children[1] : rsec, items = outer ? [...list.children] : [...rsec.children].slice(1), tpl = items[0];
    if (tpl) { const nodes = revs.slice(0, 6).map((r) => { const c = tpl.cloneNode(true), l = L(c).filter((x) => x.tagName !== 'P');
      l[0].textContent = r.author_name || 'Покупатель'; l.filter((x) => /Покупка подтверждена/.test(x.textContent)).forEach((x) => x.remove());
      const dt = l.find((x) => /\d{4}|^\d+ [а-я]{3}/.test(x.textContent)); if (dt) dt.textContent = dateRu(r.created_at);
      const pn = l.find((x) => x !== l[0] && x !== dt && x.textContent.trim().length > 8 && x.isConnected && !/Покупка/.test(x.textContent)); if (pn) pn.textContent = r.products?.name ?? '';
      $$(c, 'span').filter((s) => s.textContent.trim() === 'star').forEach((s, i) => (s.style.fontVariationSettings = `'FILL' ${i < r.rating ? 1 : 0}`));
      const q = c.querySelector('p'); if (q) q.textContent = [r.pros && `Достоинства: ${r.pros}`, r.cons && `Недостатки: ${r.cons}`, r.body].filter(Boolean).join(' ') || '—'; return c; });
      items.forEach((x) => x.remove()); const holder = outer ? list : rsec; nodes.length ? holder.append(...nodes) : holder.append(empty('Отзывов о товарах магазина пока нет')); }
  }
  const psec2 = $$(root, 'section').find((s) => /^Самовывоз/.test(s.querySelector('h2')?.textContent ?? ''));
  if (psec2) { const ps = $$(psec2, 'p'); if (!pts.length) psec2.remove(); else { const tp = ps[0]; ps.slice(1).forEach((x) => x.remove()); tp.parentElement.replaceChildren(...pts.map((pt) => { const c = tp.cloneNode(true); L(c).pop().textContent = `${pt.address}${pt.hours ? ` (${pt.hours})` : ''}`; return c; })); } }
  // поиск и сортировка товаров
  const gridEl = productGrids(root)[0], q = root.querySelector('input[placeholder*="Поиск"]'), srt = [...root.querySelectorAll('select')].find((s) => /популярност/i.test(s.textContent));
  if (gridEl) { const base = [...gridEl.children]; base.forEach((c, i) => { const o = offers[i]; if (o) { c.dataset.price = o.price; c.dataset.rate = o.products.rating; } });
    const apply = () => { const term = (q?.value ?? '').toLowerCase(); let arr = [...base]; const m = srt?.selectedIndex ?? 0; if (m === 1) arr.sort((a, b) => a.dataset.price - b.dataset.price); else if (m === 2) arr.sort((a, b) => b.dataset.price - a.dataset.price); else if (m === 3) arr.sort((a, b) => b.dataset.rate - a.dataset.rate);
      arr.forEach((c) => { c.dataset.q = c.textContent.toLowerCase().includes(term) ? '' : '1'; c.hidden = c.dataset.cf === '1' || c.dataset.q === '1'; }); gridEl.replaceChildren(...arr); };
    if (q) q.oninput = apply; if (srt) srt.onchange = apply; }
  // подписка и чат
  const fb = root.querySelector('[id^="follow-btn"],button[onclick*="toggleFollow"]'); let following = (fl ?? []).length > 0;
  if (fb) { fb.removeAttribute('onclick'); const lab = leaves(fb).filter((x) => !x.classList.contains('material-symbols-outlined')).pop(), ic = fb.querySelector('.material-symbols-outlined');
    const paint = () => { if (lab) lab.textContent = following ? 'Вы подписаны' : 'Подписаться на магазин'; if (ic) ic.textContent = following ? 'bookmark_added' : 'bookmark_add'; }; paint();
    fb.onclick = async (e) => { e.preventDefault(); if (!user) { toast('Войдите, чтобы подписаться'); location.hash = '#/login'; return; }
      const { error: er } = following ? await supabase.from('store_follows').delete().match({ user_id: user.id, seller_id: id }) : await supabase.from('store_follows').insert({ user_id: user.id, seller_id: id }); if (!er) { following = !following; paint(); } }; }
  $$(root, 'button').filter((b) => /^Написать/.test(b.textContent.trim())).forEach((b) => (b.onclick = () => (location.hash = '#/chat')));
}
