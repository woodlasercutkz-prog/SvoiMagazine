import { supabase, getUser } from './supabase.js';
import { fmt, PRICE, img, leaves, $$, empty, gate, toast, modal, esc, param, L } from './ui.js';

const clean = (el, re) => leaves(el).filter((n) => re.test(n.textContent.trim())).forEach((n) => n.remove());
const names = (p) => { const f = p?.full_name?.trim(); return f ? f.split(/\s+/).map((w, i) => (i ? w[0] + '.' : w)).join(' ') : 'Покупатель'; };
const dateRu = (d) => new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

// Встроенные обработчики макетов (скрипты экранов не переносились)
Object.assign(window, {
  addToCart() {}, addMobileCart() {}, toggleFollow(b) { b.classList.toggle('opacity-70'); }, toggleFollowMobile(b) { b.classList.toggle('opacity-70'); },
  searchStoreProducts() {}, searchMobileProducts() {}, filterStoreCategory() {}, setStatusMode() {}, setMobileStatusMode() {},
  setRequestMode(m) { window.__mode?.(m); }, setMobileMode(m) { window.__mode?.(m); }
});

// ---------- Адреса и постаматы ----------
let ADDR = {};
const ADDR_FIELDS = (kind, a = {}) => kind === 'postomat'
  ? [{ name: 'title', label: 'Номер постамата', value: a.title, required: true }, { name: 'city', label: 'Город', value: a.city || 'Алматы', required: true }, { name: 'street', label: 'Адрес постамата', value: a.street, required: true }]
  : [{ name: 'title', label: 'Название (Дом, Работа)', value: a.title, required: true }, { name: 'city', label: 'Город', value: a.city || 'Алматы', required: true }, { name: 'street', label: 'Улица и дом', value: a.street, required: true }, { name: 'apartment', label: 'Квартира, подъезд, этаж', value: a.apartment }];

function fillAddr(c, a, kind) {
  const ls = L(c).filter((n) => n.tagName !== 'BUTTON');
  if (kind === 'postomat') {
    clean(c, /Ежедневно|Свободно|ячеек/);
    for (const n of L(c).filter((x) => x.tagName !== 'BUTTON')) {
      const t = n.textContent.trim();
      if (/^Постамат/.test(t)) n.textContent = a.title;
      else if (/^Основной$|\sкм$/.test(t)) a.is_default ? (n.textContent = 'Основной') : n.remove();
      else if (/^г\.|^Алматы|^Астана|ул\.|пр\./.test(t)) n.textContent = `${a.city}, ${a.street}`;
    }
  } else {
    let i = 0; ls[0].textContent = a.title;
    if (/По умолчанию/.test(ls[1]?.textContent)) { if (!a.is_default) ls[1].remove(); i = 1; }
    if (ls[i + 1]) ls[i + 1].textContent = `${a.city}, ${a.street}`;
    if (ls[i + 2]) a.apartment ? (ls[i + 2].textContent = a.apartment) : ls[i + 2].remove();
  }
  if (kind === 'address' && !c.querySelector('button')) {
    const row = document.createElement('div'); row.className = 'flex gap-gutter-lg pt-gutter-sm';
    row.innerHTML = '<button type="button" class="text-secondary font-label text-label-md">Изменить</button><button type="button" class="text-error font-label text-label-md">Удалить</button>';
    c.appendChild(row);
  }
  c.querySelectorAll('button').forEach((b) => {
    const t = b.textContent;
    const act = /(Сделать|Выбрать) основн/.test(t) ? 'def' : /Изменить/.test(t) ? 'edit' : /delete|Удалить/.test(t) ? 'del' : null;
    if (act) Object.assign(b.dataset, { addr: act, id: a.id, kind });
  });
}

export async function hydrateAddresses(root) {
  const user = await getUser(); if (!user) return gate(root, 'Войдите, чтобы управлять адресами');
  const { data, error } = await supabase.from('addresses').select('*').order('title'); if (error) return;
  ADDR = Object.fromEntries((data ?? []).map((a) => [a.id, a]));
  const secs = $$(root, 'main section').filter((s) => s.querySelector('article'));
  const head = (s) => s?.querySelector('h1,h2,h3')?.textContent || '';
  const map = { postomat: secs.find((s) => /постамат/i.test(head(s))) ?? secs[0], address: secs.find((s) => /курьер|адрес/i.test(head(s)) && !/постамат/i.test(head(s))) ?? secs[1] };
  for (const [kind, sec] of Object.entries(map)) {
    if (!sec) continue;
    const arts = $$(sec, 'article'), box = arts[0].parentElement;
    const def = arts.find((a) => /Основной|По умолчанию/.test(a.textContent)) ?? arts[0], oth = arts.find((a) => a !== def) ?? def;
    const list = (data ?? []).filter((a) => a.kind === kind).sort((x, y) => y.is_default - x.is_default);
    box.replaceChildren(...(list.length ? list.map((a) => { const c = (a.is_default ? def : oth).cloneNode(true); fillAddr(c, a, kind); return c; }) : [empty(kind === 'postomat' ? 'Постаматов пока нет' : 'Адресов пока нет')]));
    $$(root, 'button').forEach((b) => { const m = b.textContent.trim().match(/^(Постаматы|Адреса) \(\d+\)$/); if (m) b.textContent = `${m[1]} (${(data ?? []).filter((a) => a.kind === (m[1] === 'Постаматы' ? 'postomat' : 'address')).length})`; });
    const add = $$(root, 'button').find((b) => (kind === 'postomat' ? /Найти на карте/ : /Добавить адрес($|\s*[^и])/).test(b.textContent.trim())) ?? (kind === 'address' ? $$(root, 'button').find((b) => /Добавить адрес или постамат/.test(b.textContent)) : null);
    if (add) add.onclick = async (e) => {
      e.preventDefault(); let kind2 = kind;
      if (/или постамат/.test(add.textContent)) { const k = await modal('Что добавить?', [{ name: 'k', label: 'Введите: адрес или постамат', value: 'адрес', required: true }]); if (!k) return; kind2 = /постамат/i.test(k.k) ? 'postomat' : 'address'; }
      const v = await modal(kind2 === 'postomat' ? 'Добавить постамат' : 'Новый адрес', ADDR_FIELDS(kind2)); if (!v) return;
      const { error: er } = await supabase.from('addresses').insert({ ...v, kind: kind2, user_id: user.id, is_default: !(data ?? []).some((a) => a.kind === kind2) });
      er ? toast('Не удалось сохранить') : window.dispatchEvent(new Event('hashchange'));
    };
  }
}

// ---------- Оплата и бонусы ----------
const sign = (n) => (n >= 0 ? '+' : '−');
export async function hydrateCards(root) {
  const user = await getUser(); if (!user) return gate(root, 'Войдите, чтобы увидеть способы оплаты');
  const [{ data: prof }, { data: cards }, { data: bonus }] = await Promise.all([
    supabase.from('profiles').select('bonus_balance,installment_limit').eq('id', user.id).maybeSingle(),
    supabase.from('payment_methods').select('*').order('is_default', { ascending: false }),
    supabase.from('bonus_transactions').select('*').order('created_at', { ascending: false }).limit(20)
  ]);
  const ls = leaves(root);
  const after = (re, v, sub) => { const i = ls.findIndex((n) => re.test(n.textContent)); if (i < 0) return; if (v != null) ls[i + 1].textContent = v; if (sub != null && ls[i + 2]) ls[i + 2].textContent = sub; };
  after(/^Бонусный счёт/, `${fmt(prof?.bonus_balance ?? 0)} ₸`);
  const lim = prof?.installment_limit ?? 0;
  after(/лимит рассрочки/i, `${fmt(lim)} ₸`, lim ? 'Доступно для 0-0-12 и 0-0-24' : 'Лимит назначается после проверки');

  const csec = $$(root, 'section').find((s) => s.querySelector('article') && /[•*]{3,}\s*\d{4}/.test(s.textContent) && !/История бонусов/.test(s.querySelector('h1,h2,h3')?.textContent || ''));
  if (csec) {
    const arts = $$(csec, 'article'), box = arts[0].parentElement;
    const def = arts.find((a) => /Основная/.test(a.textContent)) ?? arts[0], oth = arts.find((a) => a !== def) ?? def;
    box.replaceChildren(...((cards ?? []).length ? cards.map((k) => {
      const c = (k.is_default ? def : oth).cloneNode(true);
      for (const n of L(c).filter((x) => x.tagName !== 'BUTTON')) {
        const t = n.textContent.trim();
        if (/[•*]{3,}|\d{4}$/.test(t) && !/^Срок/.test(t)) n.textContent = `${k.brand || 'Карта'} •••• ${k.last4}`;
        else if (/^До \d\d\/\d\d/.test(t)) n.textContent = [k.exp && `До ${k.exp}`, k.is_default && 'По умолчанию'].filter(Boolean).join(' • ') || n.remove();
        else if (/^Срок/.test(t)) k.exp ? (n.textContent = `Срок действия: ${k.exp}`) : n.remove();
        else if (/^Владелец/.test(t)) k.holder ? (n.textContent = `Владелец: ${k.holder}`) : n.remove();
        else if (/^Основная$/.test(t) && !k.is_default) n.remove();
      }
      c.querySelectorAll('button').forEach((b) => { const t = b.textContent; const a = /основн/i.test(t) ? 'cdef' : /delete|Удалить|Отвязать/.test(t) ? 'cdel' : null; if (a) Object.assign(b.dataset, { addr: a, id: k.id }); });
      return c;
    }) : [empty('Карт пока нет')]));
    const add = $$(root, 'button').find((b) => /Привязать карту|Добавить карту/.test(b.textContent));
    if (add) add.onclick = async (e) => {
      e.preventDefault();
      const v = await modal('Новая карта', [{ name: 'brand', label: 'Платёжная система (Visa, Mastercard)', required: true }, { name: 'last4', label: 'Последние 4 цифры', required: true, max: 4, pattern: '\\d{4}', mode: 'numeric' }, { name: 'exp', label: 'Срок действия (ММ/ГГ)', max: 5 }, { name: 'holder', label: 'Имя на карте', max: 40 }], 'Добавить', 'Полный номер карты и CVC не вводите: сохраняются только последние 4 цифры.');
      if (!v) return;
      const { error } = await supabase.from('payment_methods').insert({ ...v, user_id: user.id, is_default: !(cards ?? []).length });
      error ? toast('Не удалось добавить карту') : window.dispatchEvent(new Event('hashchange'));
    };
  }
  const hsec = $$(root, 'section').find((s) => /История бонусов/.test(s.querySelector('h1,h2,h3')?.textContent || ''));
  if (hsec) {
    const list = hsec.children[1]; if (!list) return;
    const pos = [...list.children].find((r) => /^\+/.test(L(r).pop()?.textContent.trim())) ?? list.children[0], neg = [...list.children].find((r) => /^[−-]/.test(L(r).pop()?.textContent.trim())) ?? pos;
    list.replaceChildren(...((bonus ?? []).length ? bonus.map((b) => {
      const r = (b.amount >= 0 ? pos : neg).cloneNode(true), l = L(r);
      l[0].textContent = b.reason + (b.order_id ? ` · SM-${b.order_id}` : ''); if (l[1] && l.length > 2) l[1].textContent = dateRu(b.created_at);
      l[l.length - 1].textContent = `${sign(b.amount)} ${fmt(Math.abs(b.amount))} ₸`;
      return r;
    }) : [empty('Операций с бонусами пока нет')]));
  }
}

// ---------- Возврат / обмен ----------
export async function hydrateReturns(root) {
  const user = await getUser(); if (!user) return gate(root, 'Войдите, чтобы оформить возврат');
  const { data, error } = await supabase.from('order_items').select('id,order_id,name,price,qty,products(image),sellers(name),orders!inner(created_at,payment,user_id)').eq('orders.user_id', user.id).order('order_id', { ascending: false }).limit(10);
  if (error) return;
  const items = data ?? [];
  if (!items.length) return gate(root, 'Пока нет заказов, по которым можно оформить возврат', '<a href="#catalog" class="inline-flex justify-center px-gutter-xl py-gutter-md rounded border border-outline-variant font-label text-label-lg">Перейти в каталог</a>');
  const im0 = $$(root, 'main img').find((i) => i.closest('label')?.querySelector('input') || i.parentElement.querySelector('input')), tpl = im0.closest('label') ?? im0.parentElement, box = tpl.parentElement;
  box.replaceChildren(...items.map((it, i) => {
    const c = tpl.cloneNode(true), inp = c.querySelector('input');
    inp.type = 'radio'; inp.name = 'return-item'; inp.value = it.id; inp.checked = i === 0;
    const im = c.querySelector('img'); im.src = img(it.products?.image); im.alt = it.name;
    const l = L(c); l[0].textContent = it.name; if (l.length > 2) l[1].textContent = `Продавец: ${it.sellers?.name ?? ''} • ${it.qty} шт.`; l[l.length - 1].textContent = `${fmt(it.price * it.qty)} ₸`;
    return c;
  }));
  $$(root, 'section img').filter((im) => !box.contains(im)).forEach((im) => im.closest('div')?.remove());
  const ex = root.querySelector('[id*="exchange-options"]'); if (ex) { $$(ex, 'label').forEach((l) => l.remove()); const h = L(ex)[0]; if (h) h.textContent = 'Опишите в комментарии, на какой товар хотите обменять'; }
  const meth = $$(root, 'label').filter((l) => l.querySelector('input') && /Постамат|Пункт/.test(l.textContent)); meth.slice(0, 2).forEach((l) => (l.querySelector('input').name = 'return-method')); const MT = [['Через постамат', 'QR-код для ячейки появится после оформления'], ['Передать курьеру', 'Курьер заберёт товар по адресу доставки']];
  meth.slice(2).forEach((l) => l.remove());
  meth.slice(0, 2).forEach((l, i) => { const t = L(l); l.querySelector('input').value = MT[i][0]; if (t[0]) t[0].textContent = MT[i][0]; if (t[1]) t[1].textContent = MT[i][1]; else if (t[0]) t[0].title = MT[i][1]; });

  const btnR = $$(root, 'button').find((b) => /Возврат денег|Вернуть/.test(b.textContent) && b.getAttribute('onclick')), btnE = $$(root, 'button').find((b) => /Обмен/.test(b.textContent) && b.getAttribute('onclick'));
  const clsOn = btnR?.className, clsOff = btnE?.className; let mode = 'return';
  const submit = $$(root, 'button').find((b) => /Оформить|Отправить заявку/.test(b.textContent));
  const cur = () => items.find((x) => x.id === root.querySelector('input[name="return-item"]:checked')?.value) ?? items[0];
  const sync = () => {
    const it = cur(), total = it.price * it.qty;
    for (const n of leaves(root)) {
      const t = n.textContent.trim();
      if (/^(№ )?SM-\d+$/.test(t)) n.textContent = `${t.startsWith('№') ? '№ ' : ''}SM-${it.order_id}`;
      else if (/^Доступно до/.test(t)) n.textContent = `Доступно до ${new Date(new Date(it.orders.created_at).getTime() + 14 * 864e5).toLocaleDateString('ru-RU')}`;
      else if (/^(2\. )?Причина (возврата|обмена)$/.test(t)) n.textContent = `${t.startsWith('2') ? '2. ' : ''}Причина ${mode === 'exchange' ? 'обмена' : 'возврата'}`;
      else if (/получить [\d\s]+₸/.test(t)) n.textContent = t.replace(/(получить\s*)[\d\s\u00a0]+₸/, `$1${fmt(total)} ₸`);
      else if (/^(Карта ••|На карту ••)/.test(t)) n.textContent = it.orders.payment === 'installment' ? 'Закрытие рассрочки' : 'На карту оплаты';
      else if (PRICE.test(t) && !/^0\s?₸$/.test(t) && !box.contains(n) && !ex?.contains(n)) n.textContent = `${fmt(total)} ₸`;
      else if (/^Товаров выбрано/.test(t)) n.textContent = `Товаров выбрано: ${it.qty} шт.`;
    }
  };
  window.__mode = (m) => {
    mode = m; if (btnR && btnE) { btnR.className = m === 'return' ? clsOn : clsOff; btnE.className = m === 'exchange' ? clsOn : clsOff; }
    ex?.classList.toggle('hidden', m !== 'exchange');
    if (submit) { const l = L(submit).pop() ?? submit; l.textContent = m === 'exchange' ? 'Оформить обмен' : 'Оформить возврат'; }
    sync();
  };
  root.addEventListener('change', (e) => { if (e.target.name === 'return-item') sync(); });
  window.__mode('return');
  if (submit) submit.onclick = async (e) => {
    e.preventDefault();
    const it = cur(), reason = root.querySelector('input[name^="reason"]:checked')?.closest('label')?.textContent.trim().replace(/\s+/g, ' ') || 'Не указана';
    const how = root.querySelector('input[name="return-method"]:checked')?.closest('label')?.querySelector('span')?.textContent.trim();
    const note = (root.querySelector('textarea')?.value ?? '').trim();
    const { data: row, error: er } = await supabase.from('returns').insert({ user_id: user.id, order_item_id: it.id, kind: mode, reason, comment: [how && `Способ: ${how}`, note].filter(Boolean).join('. ') || null }).select('id').single();
    if (er) return toast('Не удалось оформить заявку');
    toast(mode === 'exchange' ? 'Заявка на обмен создана' : 'Заявка на возврат создана'); location.hash = `#/return-status?id=${row.id}`;
  };
}

// ---------- Отзывы ----------
async function pickProduct(user) {
  let id = param('p');
  if (!id) { const { data } = await supabase.from('order_items').select('product_id,orders!inner(user_id)').eq('orders.user_id', user?.id ?? '').order('order_id', { ascending: false }).limit(1); id = data?.[0]?.product_id; }
  if (!id) { const { data } = await supabase.from('products').select('id').order('created_at').limit(1); id = data?.[0]?.id; }
  if (!id) return null;
  return (await supabase.from('products').select('id,name,image,rating,reviews_count,offers(price)').eq('id', id).maybeSingle()).data;
}

export async function hydrateReview(root) {
  const user = await getUser(); if (!user) return gate(root, 'Войдите, чтобы написать отзыв');
  const [p, { data: prof }] = await Promise.all([pickProduct(user), supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle()]);
  if (!p) return gate(root, 'Не нашли товар для отзыва', '<a href="#catalog" class="underline">В каталог</a>');
  const aside = root.querySelector('aside') ?? root; const im = aside.querySelector('img'); if (im) { im.src = img(p.image); im.alt = p.name; }
  const al = L(aside).filter((n) => n.tagName !== 'BUTTON'); const bi = al.findIndex((n) => /^Покупка подтверждена$/.test(n.textContent.trim())), cand = [al[bi - 1], al[bi + 1]].filter((n) => n && n.textContent.trim().length > 12 && !/подтвержд/.test(n.textContent)); const nm = cand[0]; if (nm) nm.textContent = p.name;
  al.filter((n) => n !== nm && /^Заказ|Куплен|^от \d/i.test(n.textContent.trim())).forEach((n) => n.remove());
  const stars = $$(root, 'button').filter((b) => /^star$/.test(b.textContent.trim())); let rate = 5;
  const lab = leaves(root).find((n) => /из 5/.test(n.textContent)); const WORD = ['', 'Ужасно', 'Плохо', 'Нормально', 'Хорошо', 'Отлично'];
  const paint = () => { stars.forEach((s, i) => { s.firstElementChild.style.fontVariationSettings = `'FILL' ${i < rate ? 1 : 0}`; s.classList.toggle('opacity-40', i >= rate); }); if (lab) lab.textContent = `${WORD[rate]} • ${rate} из 5`; };
  stars.forEach((s, i) => (s.onclick = (e) => { e.preventDefault(); rate = i + 1; paint(); })); paint();
  const f = (id) => root.querySelector('#' + id) ?? root.querySelector(`[name="${id}"]`);
  const tas = $$(root, 'textarea'); tas.forEach((t) => (t.value = ''));
  $$(root, 'main img').filter((x) => x !== im && !aside.contains(x)).forEach((x) => x.closest('div')?.remove());
  const who = leaves(root).find((n) => /от имени/.test(n.textContent)); if (who) who.textContent = `Опубликовать от имени ${names(prof)}`;
  const btn = $$(root, 'button').find((b) => /Опубликовать отзыв|Отправить отзыв/.test(b.textContent));
  const form = root.querySelector('form'); form?.addEventListener('submit', (e) => e.preventDefault());
  if (btn) btn.onclick = async (e) => {
    e.preventDefault();
    const [pros, cons, body] = [f('review-pros')?.value ?? tas[0]?.value, f('review-cons')?.value ?? tas[1]?.value, f('review-comment')?.value ?? tas[2]?.value].map((v) => (v ?? '').trim() || null);
    if (!pros && !cons && !body) return toast('Напишите хотя бы одно поле отзыва');
    const { error } = await supabase.from('reviews').insert({ product_id: p.id, user_id: user.id, rating: rate, pros, cons, body, author_name: names(prof) });
    if (error) return toast('Не удалось отправить отзыв');
    toast('Отзыв отправлен на модерацию'); location.hash = `#/reviews?p=${p.id}`;
  };
}

export async function hydrateReviews(root) {
  const user = await getUser(); const p = await pickProduct(user);
  if (!p) return gate(root, 'Товар не найден', '<a href="#catalog" class="underline">В каталог</a>');
  const { data } = await supabase.from('reviews').select('*').eq('product_id', p.id).eq('status', 'published').order('created_at', { ascending: false });
  const rs = data ?? [], n = rs.length, avg = n ? rs.reduce((s, r) => s + r.rating, 0) / n : 0;
  const price = [...(p.offers ?? [])].sort((a, b) => a.price - b.price)[0]?.price;
  const im = root.querySelector('main img'); if (im) { im.src = img(p.image); im.alt = p.name; }
  for (const x of leaves(root)) {
    const t = x.textContent.trim();
    if (/^Отзывы о /.test(t)) x.textContent = `Отзывы о ${p.name}`;
    else if (/^Apple|Смартфон|iPhone/.test(t) && x.closest('main') && !x.closest('article') && t.length > 12 && !/^Отзывы/.test(t)) x.textContent = p.name;
    else if (PRICE.test(t) && !x.closest('article') && price) x.textContent = `${fmt(price)} ₸`;
    else if (/^\d[.,]\d$/.test(t)) x.textContent = avg.toFixed(1);
    else if (/На основе/.test(t)) x.textContent = `На основе ${n} отзывов`;
    else if (/×\s*\d+\s*мес/.test(t) && !x.closest('article') && price) x.textContent = `${fmt(price / 12)} ₸ × 12 мес`;
    else if (/рекомендуют/.test(t)) x.textContent = `${n ? Math.round(rs.filter((r) => r.rating >= 4).length / n * 100) : 0}% рекомендуют`;
  }
  $$(root, 'section').filter((s) => /Фото покупателей|Фотографии покупателей/.test(s.querySelector('h2,h3')?.textContent || '')).forEach((s) => s.remove());
  for (const x of leaves(root).filter((z) => /^[1-5] ★$/.test(z.textContent.trim()))) {
    const row = x.parentElement, k = Number(x.textContent[0]), c = rs.filter((r) => r.rating === k).length;
    const num = leaves(row).filter((z) => /^\d+$/.test(z.textContent.trim())).pop(); if (num) num.textContent = c;
    const bar = row.querySelector('div > div'); if (bar) bar.style.width = `${n ? Math.round(c / n * 100) : 0}%`;
  }
  $$(root, 'span').filter((s) => s.textContent.trim() === 'star' && !s.closest('article')).slice(0, 5).forEach((s, i) => (s.style.fontVariationSettings = `'FILL' ${i < Math.round(avg) ? 1 : 0}`));
  const art = $$(root, 'article'); if (!art.length) return;
  const box = art[0].parentElement, tpl = art[0], pLab = tpl.querySelector('p');
  const mk = (r) => {
    const c = tpl.cloneNode(true), sp = L(c);
    sp[0].textContent = r.author_name || 'Покупатель';
    const dt = sp.find((z) => /\d{4}/.test(z.textContent) && z !== sp[0]); if (dt) dt.textContent = dateRu(r.created_at);
    $$(c, 'span').filter((s) => s.textContent.trim() === 'star').forEach((s, i) => (s.style.fontVariationSettings = `'FILL' ${i < r.rating ? 1 : 0}`));
    c.querySelectorAll('p,img,button').forEach((x) => x.remove());
    L(c).filter((z) => z !== sp[0] && z !== dt).forEach((z) => z.remove());
    [['Достоинства:', r.pros], ['Недостатки:', r.cons], ['', r.body]].filter(([, v]) => v).forEach(([lb, v]) => {
      const q = pLab.cloneNode(true); q.innerHTML = lb ? `<span class="font-semibold">${lb}</span> ${esc(v)}` : esc(v); c.appendChild(q);
    });
    c.dataset.rating = r.rating; return c;
  };
  box.replaceChildren(...(n ? rs.map(mk) : [empty('Отзывов пока нет. Станьте первым')]));
  const cnt = { 'Все': n, '5': rs.filter((r) => r.rating === 5).length, '4': rs.filter((r) => r.rating === 4).length, '3': rs.filter((r) => r.rating <= 3).length, 'С фото': rs.filter((r) => r.photos?.length).length };
  $$(root, 'button').forEach((b) => {
    const t = b.textContent.trim(), m = t.match(/^(Все|С фото|5|4|3)\b/); if (!m) return;
    const k = m[1]; if (/\(\d+\)/.test(t)) b.textContent = t.replace(/\(\d+\)/, `(${cnt[k]})`);
    b.onclick = () => $$(box, 'article').forEach((a) => { const r = Number(a.dataset.rating); a.hidden = !(k === 'Все' || (k === '3' ? r <= 3 : String(r) === k) || (k === 'С фото' && false)); });
  });
  const wr = $$(root, 'a,button').find((x) => /Написать отзыв/.test(x.textContent)); if (wr) wr.onclick = (e) => { e.preventDefault(); location.hash = `#/review?p=${p.id}`; };
}

// ---------- Делегированные действия (адреса, карты) ----------
export async function buyerClick(e) {
  const b = e.target.closest('button[data-addr]'); if (!b) return;
  const user = await getUser(); if (!user) return;
  const { addr, id, kind } = b.dataset; let er;
  if (addr === 'def') { await supabase.from('addresses').update({ is_default: false }).eq('user_id', user.id).eq('kind', kind); ({ error: er } = await supabase.from('addresses').update({ is_default: true }).eq('id', id)); }
  else if (addr === 'del') ({ error: er } = await supabase.from('addresses').delete().eq('id', id));
  else if (addr === 'edit') { const v = await modal('Изменить адрес', ADDR_FIELDS(kind, ADDR[id])); if (!v) return; ({ error: er } = await supabase.from('addresses').update(v).eq('id', id)); }
  else if (addr === 'cdef') { await supabase.from('payment_methods').update({ is_default: false }).eq('user_id', user.id); ({ error: er } = await supabase.from('payment_methods').update({ is_default: true }).eq('id', id)); }
  else if (addr === 'cdel') ({ error: er } = await supabase.from('payment_methods').delete().eq('id', id));
  er ? toast('Не удалось выполнить действие') : window.dispatchEvent(new Event('hashchange'));
}
