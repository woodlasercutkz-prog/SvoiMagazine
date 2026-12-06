import { supabase, getUser } from './supabase.js';
import { fmt, PRICE, PH, img, leaves, $$, empty, gate, toast, BUTTON_CLASS } from './ui.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => Number(String(v ?? '').replace(/\D/g, '')) || 0;
const txt = (cell, v) => { const l = leaves(cell).filter((n) => n.tagName !== 'IMG' && !n.classList.contains('material-symbols-outlined')); (l[0] ?? cell).textContent = v; };
const INPUT = 'w-full rounded border border-outline-variant px-gutter-md py-gutter-md font-body text-body-md';

// Пользователь + его магазин. Иначе показываем «войдите» / «создайте магазин».
const PERMS = { manager: ['orders', 'catalog', 'reviews', 'returns', 'promos', 'activation'], logistics: ['orders', 'shipments', 'delivery'], accountant: ['orders', 'analytics', 'finance', 'settings'] };
const ROLE_RU = { admin: 'Администратор', manager: 'Менеджер', logistics: 'Сборщик', accountant: 'Бухгалтер' };
export const can = (c, perm) => !perm || c.owner || c.role === 'admin' || (PERMS[c.role] ?? []).includes(perm);
export async function ctx(root, perm) {
  const c = await ctx0(root);
  if (c && !can(c, perm)) { gate(root, `У вашей роли («${ROLE_RU[c.role] ?? c.role}») нет доступа к этому разделу`, '<a href="#seller-cabinet" class="underline">В кабинет</a>'); return null; }
  return c;
}
async function ctx0(root) {
  const user = await getUser();
  if (!user) { gate(root, 'Войдите, чтобы открыть кабинет продавца'); return null; }
  const { data: seller } = await supabase.from('sellers').select('id,name').eq('owner_id', user.id).limit(1).maybeSingle();
  if (seller) return { user, seller, owner: true };
  const { data: mem } = await supabase.from('seller_members').select('role,sellers(id,name)').eq('user_id', user.id).limit(1);
  const m = Array.isArray(mem) ? mem[0] : mem; if (m?.sellers) return { user, seller: m.sellers, owner: false, role: m.role };
  gate(root, 'Создайте магазин, чтобы начать продавать',
    `<input id="new-store" class="${INPUT}" placeholder="Название магазина" maxlength="80"><button id="create-store" type="button" class="${BUTTON_CLASS}">Создать магазин</button>`);
  root.querySelector('#create-store').onclick = async () => {
    const name = root.querySelector('#new-store').value.trim();
    if (name.length < 2) return toast('Введите название магазина');
    const { error } = await supabase.from('sellers').insert({ owner_id: user.id, name });
    if (error) return toast('Не удалось создать магазин');
    await supabase.from('profiles').update({ is_seller: true }).eq('id', user.id);
    window.dispatchEvent(new Event('hashchange'));
  };
  return null;
}

const byStatus = (rows, get) => { const m = {}; rows.forEach((r) => { m[get(r)] ??= r; }); return m; };
const ORDER = { new: 'Новый', paid: 'Готов к выдаче', shipped: 'Готов к выдаче', delivered: 'Выдан', cancelled: 'Отменён', returned: 'Отменён' };
const ACT = { new: 'Новый', code_issued: 'Код 2FA выдан', activated: 'Активирован' };

// ---------- Кабинет ----------
export async function hydrateCabinet(root) {
  const c = await ctx(root); if (!c) return;
  const [{ data: items }, { data: acts }] = await Promise.all([
    supabase.from('order_items').select('order_id,name,price,qty,products(image),orders(status,created_at,payment,user_id)').eq('seller_id', c.seller.id).order('order_id', { ascending: false }),
    supabase.from('activation_requests').select('*').eq('seller_id', c.seller.id).order('created_at', { ascending: false })
  ]);
  const rows = items ?? [];
  const uids = [...new Set(rows.map((i) => i.orders?.user_id))].filter(Boolean);
  const { data: buyers } = uids.length ? await supabase.from('profiles').select('id,full_name,phone').in('id', uids) : { data: [] };
  const who = Object.fromEntries((buyers ?? []).map((b) => [b.id, b]));

  const day = new Date(); day.setHours(0, 0, 0, 0);
  const sum = (f) => rows.filter(f).reduce((s, i) => s + i.price * i.qty, 0);
  const active = rows.filter((i) => ['new', 'paid', 'shipped'].includes(i.orders?.status));
  const pending = (acts ?? []).filter((a) => a.status !== 'activated');
  const kp = leaves($$(root, 'main section')[0]).filter((n) => n.textContent.trim());
  kp[1].textContent = `${fmt(sum((i) => new Date(i.orders?.created_at) >= day))} ₸`;
  if (kp.length >= 9) {
    kp[2].textContent = `За всё время: ${fmt(sum(() => true))} ₸`;
    kp[4].textContent = active.length;
    kp[5].textContent = `${rows.filter((i) => i.orders?.status === 'new').length} новых • ${rows.filter((i) => ['paid', 'shipped'].includes(i.orders?.status)).length} к выдаче`;
    kp[7].textContent = pending.length;
  } else kp[2].textContent = `${rows.length} заказов • ${pending.length} запросов на 2FA-код`;

  // заказы: таблица (десктоп) или список (мобильная)
  const row = (i, mobile) => {
    const o = i.orders ?? {}, b = who[o.user_id], pay = o.payment === 'installment' ? 'Рассрочка 0-0-12' : 'Картой онлайн';
    return { id: `SM-${i.order_id}`, name: i.name, price: `${fmt(i.price * i.qty)} ₸`, st: ORDER[o.status] ?? 'Новый', buyer: `${b?.full_name || 'Покупатель'} • ${b?.phone ?? ''}`, pay, image: i.products?.image, mobile };
  };
  const tbody = root.querySelector('tbody');
  if (tbody) {
    const tpl = byStatus([...tbody.rows], (r) => leaves(r).pop().textContent.trim()), first = tbody.rows[0];
    tbody.replaceChildren(...(rows.length ? rows.map((i) => {
      const d = row(i), r = (tpl[d.st] ?? first).cloneNode(true);
      txt(r.cells[0], d.id); txt(r.cells[1], d.name); txt(r.cells[2], d.buyer); txt(r.cells[3], d.pay); txt(r.cells[4], d.price); txt(r.cells[5], d.st);
      const im = r.querySelector('img'); if (im) im.src = img(d.image);
      return r;
    }) : [(() => { const r = document.createElement('tr'); r.innerHTML = '<td colspan="6" class="text-center py-gutter-xl text-on-surface-variant">Заказов пока нет</td>'; return r; })()]));
    const cnt = { 'Все': rows.length, 'Новые': rows.filter((i) => i.orders?.status === 'new').length, 'В Постамат': rows.filter((i) => ['paid', 'shipped'].includes(i.orders?.status)).length, 'Выданы': rows.filter((i) => i.orders?.status === 'delivered').length };
    $$(root, 'button').forEach((b) => { const m = b.textContent.trim().match(/^(Все|Новые|В Постамат|Выданы) \(/); if (m) b.textContent = `${m[1]} (${cnt[m[1]]})`; });
  } else {
    const sec = $$(root, 'section').find((s) => /Список заказов/.test(s.textContent)), list = sec.children[1];
    const tpl = byStatus([...list.children], (r) => leaves(r).pop().textContent.trim()), first = list.children[0];
    list.replaceChildren(...(rows.length ? rows.map((i) => {
      const d = row(i), r = (tpl[d.st] ?? first).cloneNode(true), l = leaves(r).filter((n) => n.tagName !== 'IMG' && n.textContent.trim());
      l[0].textContent = d.name; l[1].textContent = `${d.id} • ${d.pay}`; l[2].textContent = d.price; l[3].textContent = d.st;
      const im = r.querySelector('img'); if (im) im.src = img(d.image);
      return r;
    }) : [empty('Заказов пока нет')]));
    const t = leaves(sec).find((n) => /всего/.test(n.textContent)); if (t) t.textContent = `${rows.length} всего`;
  }

  // 2FA: очередь заявок и генератор кода
  const renderQueue = (list) => {
    const h = $$(root, 'h3').find((n) => /Заявки на активацию/.test(n.textContent)); if (!h) return;
    const col = h.parentElement.parentElement, box = col.children[1], cnt = leaves(h.parentElement).find((n) => /в очереди/.test(n.textContent));
    if (cnt) cnt.textContent = `${list.filter((a) => a.status !== 'activated').length} в очереди`;
    const tpl = byStatus([...box.children], (r) => leaves(r).filter((n) => n.tagName === 'SPAN')[1]?.textContent.trim()), first = box.children[0];
    box.replaceChildren(...(list.length ? list.map((a) => {
      const r = (tpl[ACT[a.status]] ?? first).cloneNode(true), sp = leaves(r).filter((n) => n.tagName === 'SPAN');
      sp[0].textContent = a.phone; sp[1].textContent = ACT[a.status];
      const p = r.querySelector('p'); if (p) p.textContent = `Заявка от ${new Date(a.created_at).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`;
      return r;
    }) : [empty('Заявок пока нет')]));
  };
  renderQueue(acts ?? []);
  let all = acts ?? [];
  const codeEl = root.querySelector('#generated-2fa-code, #m-generated-2fa-code');
  const phoneEl = root.querySelector('#seller-buyer-phone') ?? $$(root, 'section').find((s) => /Генерация 2FA/.test(s.textContent))?.querySelector('input');
  const left = leaves(root).find((n) => /Действителен/.test(n.textContent));
  if (codeEl) codeEl.textContent = '— — —'; if (left) left.textContent = 'Введите номер и нажмите «Сгенерировать»';
  if (phoneEl) { phoneEl.value = ''; phoneEl.placeholder = '+7 (___) ___-__-__'; }
  const gen = root.querySelector('#gen-2fa-btn, #m-gen-2fa-btn');
  if (gen) gen.onclick = async (e) => {
    e.preventDefault();
    const digits = (phoneEl?.value ?? '').replace(/\D/g, '');
    if (digits.length < 10) return toast('Введите номер покупателя');
    const buf = new Uint32Array(1); crypto.getRandomValues(buf);
    const code = String(100000 + (buf[0] % 900000));
    const { data, error } = await supabase.from('activation_requests').insert({ seller_id: c.seller.id, phone: '+7' + digits.slice(-10), code, status: 'code_issued', expires_at: new Date(Date.now() + 5 * 60000).toISOString() }).select().single();
    if (error) return toast('Не удалось создать код');
    codeEl.textContent = `${code.slice(0, 3)} ${code.slice(3)}`; if (left) left.textContent = 'Действителен 5 минут';
    all = [data, ...all]; renderQueue(all);
  };
  $$(root, 'button').filter((b) => /^Отправить/.test(b.textContent.trim())).forEach((b) => { b.onclick = (e) => { e.preventDefault(); toast('Отправка SMS подключается вместе с SMS-провайдером'); }; });
}

// ---------- Добавление товара ----------
export async function hydrateAddProduct(root) {
  const c = await ctx(root, 'catalog'); if (!c) return;
  const $ = (id) => root.querySelector('#' + id);
  const { data: cats } = await supabase.from('categories').select('id,name').order('sort');
  $('prod-cat').innerHTML = (cats ?? []).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('');
  [['prod-title', 'Название товара'], ['prod-brand', 'Бренд'], ['prod-sku', 'Артикул'], ['prod-price', '0'], ['prod-old-price', '0'], ['prod-stock', '0']].forEach(([id, ph]) => { $(id).value = ''; $(id).placeholder = ph; });
  const desc = root.querySelector('textarea'); desc.value = '';
  const photos = $$(root, 'section').find((s) => /Фотографии/.test(s.textContent)); photos?.querySelectorAll('img').forEach((i) => i.closest('div').remove());

  const aside = root.querySelector('aside'), pv = leaves(aside).filter((n) => n.textContent.trim() && !/^(ПРЕДПРОСМОТР|Опубликовать|Сохранить)/.test(n.textContent.trim()) && n.tagName === 'SPAN');
  const pim = aside.querySelector('img'); if (pim) pim.src = PH;
  const [badge, pname, pprice, psub] = [pv[0], pv[1], pv[2], pv[3]];
  const draw = () => {
    if (pname) pname.textContent = $('prod-title').value || 'Название товара';
    const p = num($('prod-price').value); if (pprice) pprice.textContent = `${fmt(p)} ₸`;
    if (psub) psub.textContent = p ? `${fmt(p / 12)} ₸ × 12 мес` : '—';
    if (badge) badge.textContent = '0-0-12';
  };
  ['prod-title', 'prod-price'].forEach((id) => $(id).addEventListener('input', draw)); draw();

  const save = async (draft) => {
    const title = $('prod-title').value.trim(), price = num($('prod-price').value), stock = num($('prod-stock').value);
    if (title.length < 3) return toast('Введите название товара');
    if (!price) return toast('Укажите цену');
    const months = $$(root, 'form input[type=checkbox]').map((i) => [i, i.closest('label')?.textContent.match(/Рассрочка 0-0-(\d+)/)]).filter(([i, m]) => m && i.checked).map(([, m]) => Number(m[1]));
    const { data: p, error } = await supabase.from('products').insert({ name: title, brand: $('prod-brand').value.trim() || null, sku: $('prod-sku').value.trim() || null, category_id: Number($('prod-cat').value) || null, description: desc.value.trim() || null }).select('id').single();
    if (error) return toast(error.code === '23505' ? 'Такой артикул уже есть' : 'Не удалось сохранить товар');
    const { error: e2 } = await supabase.from('offers').insert({ product_id: p.id, seller_id: c.seller.id, price, old_price: num($('prod-old-price').value) || null, stock, installment_months: months, active: !draft });
    if (e2) return toast('Товар создан, но не удалось задать цену');
    toast(draft ? 'Черновик сохранён' : 'Товар опубликован'); location.hash = '#/seller-catalog';
  };
  root.querySelector('form').addEventListener('submit', (e) => e.preventDefault());
  $$(root, 'aside button').forEach((b) => { const t = b.textContent.trim(); if (/^Опубликовать/.test(t)) b.onclick = (e) => { e.preventDefault(); save(false); }; if (/^Сохранить/.test(t)) b.onclick = (e) => { e.preventDefault(); save(true); }; });
}

// ---------- Каталог продавца ----------
const STOCK = (n) => (n <= 0 ? 'Нет на складе' : n <= 5 ? 'Мало' : 'В наличии');
export async function hydrateSellerCatalog(root) {
  const c = await ctx(root, 'catalog'); if (!c) return;
  const { data, error } = await supabase.from('offers').select('id,price,stock,active,installment_months,products(name,sku,image)').eq('seller_id', c.seller.id).order('price', { ascending: false });
  if (error) return;
  const tbody = root.querySelector('tbody'), tpl = byStatus([...tbody.rows], (r) => r.cells[4].textContent.trim()), first = tbody.rows[0];
  const list = data ?? [];
  tbody.replaceChildren(...(list.length ? list.map((o) => {
    const r = (tpl[STOCK(o.stock)] ?? first).cloneNode(true), p = o.products ?? {};
    const cell0 = leaves(r.cells[0]).filter((n) => n.tagName !== 'IMG'); cell0[0].textContent = p.name; cell0[1].textContent = p.sku ?? '—';
    r.querySelector('img').src = img(p.image);
    txt(r.cells[1], `${fmt(o.price)} ₸`);
    txt(r.cells[2], o.installment_months?.length ? `0-0-${Math.max(...o.installment_months)}` : '—');
    leaves(r.cells[3]).find((n) => n.tagName === 'SPAN').textContent = `${o.stock} шт`;
    r.cells[3].querySelectorAll('button').forEach((b) => { b.dataset.oid = o.id; b.dataset.q = o.stock; b.dataset.stock = /^[-−]$/.test(b.textContent.trim()) ? 'dec' : 'inc'; });
    txt(r.cells[4], STOCK(o.stock));
    const cb = r.cells[5].querySelector('input'); cb.checked = o.active; cb.dataset.oid = o.id;
    return r;
  }) : [(() => { const r = document.createElement('tr'); r.innerHTML = '<td colspan="6" class="text-center py-gutter-xl text-on-surface-variant">Товаров пока нет. Нажмите «Добавить товар»</td>'; return r; })()]));
  const n = (f) => list.filter(f).length;
  const cnt = { 'Все': list.length, 'В наличии': n((o) => o.stock > 5), 'Мало': n((o) => o.stock > 0 && o.stock <= 5), 'Нет на складе': n((o) => o.stock <= 0) };
  $$(root, 'button').forEach((b) => { const m = b.textContent.trim().match(/^(Все|В наличии|Мало|Нет на складе) \(/); if (m) b.textContent = `${m[1]} (${cnt[m[1]]})`; });
  const q = root.querySelector('input[placeholder^="Поиск"]');
  if (q) q.oninput = () => [...tbody.rows].forEach((r) => { r.hidden = !r.textContent.toLowerCase().includes(q.value.toLowerCase()); });
}

// Делегированные обработчики (регистрируются один раз)
export async function sellerClick(e) {
  const b = e.target.closest('button[data-stock]'); if (!b) return;
  const q = Math.max(0, Number(b.dataset.q) + (b.dataset.stock === 'inc' ? 1 : -1));
  const { error } = await supabase.from('offers').update({ stock: q }).eq('id', b.dataset.oid);
  if (error) return toast('Не удалось изменить остаток');
  window.dispatchEvent(new Event('hashchange'));
}
export async function sellerChange(e) {
  const i = e.target.closest('input[data-oid]'); if (!i || i.type !== 'checkbox') return;
  const { error } = await supabase.from('offers').update({ active: i.checked }).eq('id', i.dataset.oid);
  if (error) { i.checked = !i.checked; toast('Не удалось изменить витрину'); }
}
