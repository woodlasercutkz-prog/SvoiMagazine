import QRCode from 'qrcode';
import { supabase, getUser } from './supabase.js';
import { fmt, PRICE, img, leaves, $$, gate, toast, param, L } from './ui.js';

const MON = ['янв.', 'февр.', 'мар.', 'апр.', 'мая', 'июн.', 'июл.', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
const dt = (d) => { const x = new Date(d); return `${x.getDate()} ${MON[x.getMonth()]}, ${x.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`; };
const dm = (d) => new Date(d).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
const dmy = (d) => new Date(d).toLocaleDateString('ru-RU');
const dateRu = (d) => new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
const hasPrice = (el) => leaves(el).some((n) => PRICE.test(n.textContent.trim()));
const rowOf = (im) => { let el = im; while (el.parentElement && !hasPrice(el)) el = el.parentElement; return el; };
const none = (root, text) => gate(root, text, '<a href="#orders" class="underline">К заказам</a>');
const SINCE = { shipped: 'Передан в доставку', new: 'Оформлен', paid: 'Оплачен', delivered: 'Получен', cancelled: 'Отменён', returned: 'Возврат' };
const BADGE = { new: 'Оформлен', paid: 'Оплачен', shipped: 'Готов к выдаче', delivered: 'Доставлен', cancelled: 'Отменён', returned: 'Возврат оформлен' };

async function qr(holder, text) {
  if (!holder) return;
  const i = new Image(); i.alt = 'QR-код'; i.className = 'w-full h-full object-contain';
  i.src = await QRCode.toDataURL(text, { margin: 1, width: 240 }); holder.replaceChildren(i);
}
// иконка-строка без текста (остаток от удалённых строк) убирается
const tidy = (root) => $$(root, 'span.material-symbols-outlined').forEach((ic) => {
  const p = ic.parentElement; if (!p || p === root) return;
  const has = [...p.querySelectorAll('*')].some((x) => !x.classList.contains('material-symbols-outlined') && !x.children.length && x.textContent.trim());
  if (!has && !p.querySelector('button,input,img')) p.remove();
});

export async function hydrateOrderDetail(root) {
  const user = await getUser(); if (!user) return gate(root, 'Войдите, чтобы увидеть заказ');
  const id = param('id');
  let q = supabase.from('orders').select('id,status,total,payment,created_at,addresses(kind,title,city,street),order_items(id,name,price,qty,products(sku,image),sellers(name))').eq('user_id', user.id);
  q = id ? q.eq('id', id) : q.order('id', { ascending: false }).limit(1);
  const { data, error } = await q; if (error) return;
  const o = Array.isArray(data) ? data[0] : data; if (!o) return none(root, 'Заказ не найден');
  const [{ data: pkA }, { data: ev }] = await Promise.all([
    supabase.from('order_pickups').select('*').eq('order_id', o.id).limit(1),
    supabase.from('order_events').select('status,created_at').eq('order_id', o.id).order('created_at')
  ]);
  const pk = pkA?.[0], ad = o.addresses, post = ad?.kind === 'postomat', ready = o.status === 'shipped' && pk;
  const items = o.order_items ?? [];

  // состав заказа
  const imgs = $$(root, 'main img'); if (imgs.length) {
    const rows = [...new Set(imgs.map(rowOf))], tpl = rows[0];
    const clones = items.map((it) => {
      const c = tpl.cloneNode(true), im = c.querySelector('img'); im.src = img(it.products?.image); im.alt = it.name;
      for (const n of leaves(c)) {
        const t = n.textContent.trim();
        if (n.tagName === 'H2' || n.tagName === 'H3') n.textContent = it.name;
        else if (/шт\./.test(t)) n.textContent = `${it.qty} шт.${it.products?.sku ? ` • Код товара: ${it.products.sku}` : ''}`;
        else if (/^Рассрочка/.test(t)) o.payment === 'installment' ? (n.textContent = `Рассрочка 0-0-12: ${fmt(it.price / 12)} ₸ × 12 мес`) : n.remove();
        else if (PRICE.test(t)) n.textContent = `${fmt(it.price * it.qty)} ₸`;
        else if (/^Оплачено/.test(t)) n.textContent = `${o.status === 'new' ? 'Ожидает оплаты' : 'Оплачено'} • ${o.payment === 'installment' ? 'Рассрочка 0-0-12' : 'Карта'}`;
      }
      return c;
    });
    rows.slice(1).forEach((r) => r.remove()); tpl.replaceWith(...clones);
  }
  const seller = items[0]?.sellers?.name ?? '';
  for (const n of leaves(root)) {
    const t = n.textContent.trim();
    if (/^Заказ № SM-/.test(t)) n.textContent = `Заказ № SM-${o.id}`;
    else if (/^от \d/.test(t)) n.textContent = `от ${dateRu(o.created_at)}`;
    else if (/^(Готов к выдаче|Оформлен|Оплачен|В пути)/.test(t) && n.closest('span')?.querySelector('.material-symbols-outlined')) n.textContent = BADGE[o.status] + (ready && post ? ' в Постамате' : '');
    else if (/^Продавец:/.test(t)) n.textContent = `Продавец: ${seller}`;
    else if (/^Оплачено$/.test(t)) n.textContent = o.status === 'new' ? 'Ожидает оплаты' : 'Оплачено';
    else if (/^Доставка в Постамат/.test(t)) n.textContent = post ? 'Доставка в Постамат' : 'Доставка курьером';
    else if (/^Пункт выдачи — /.test(t)) ad ? (n.textContent = post ? `Пункт выдачи — ${ad.title}` : `Адрес доставки — ${ad.title}`) : n.closest('section')?.remove();
    else if (/^(г\. |Алматы)/.test(t)) n.textContent = `${ad?.city ?? ''}, ${ad?.street ?? ''}`;
    else if (/^Постамат № \d+ •/.test(t)) ad ? (n.textContent = `${ad.title} • ${ad.street}`) : n.closest('section')?.remove();
    else if (/^ТЦ|^Ежедневно/.test(t)) n.remove();
    else if (/^Хранение до/.test(t)) pk?.until ? (n.textContent = `Хранение до ${dt(pk.until)}`) : n.remove();
    else if (/^Ячейка №/.test(t)) pk?.cell ? (n.textContent = `Ячейка № ${pk.cell}`) : n.remove();
    else if (/^\d{3} \d{3}$/.test(t)) { n.textContent = ready ? `${pk.code.slice(0, 3)} ${pk.code.slice(3)}` : '— — —'; if (ready) qr(n.parentElement.previousElementSibling, `SM:${o.id}:${pk.code}`); }
    else if (/^Отсканируйте QR-код/.test(t)) n.textContent = ready ? `Отсканируйте QR-код на экране постамата${pk.cell ? `, чтобы открыть ячейку № ${pk.cell}` : ''}.` : 'Код выдачи появится, когда заказ поступит в постамат.';
  }
  // журнал статусов
  const h = $$(root, 'h2').find((x) => /^Статус доставки/.test(x.textContent));
  if (h) {
    const box = h.nextElementSibling, tpl = box.children[0], list = ev?.length ? ev : [{ status: o.status, created_at: o.created_at }];
    box.replaceChildren(...list.map((e) => { const c = tpl.cloneNode(true), l = L(c); l[0].textContent = SINCE[e.status] ?? e.status; l[1].textContent = dt(e.created_at); const ic = c.querySelector('.material-symbols-outlined'); if (ic) ic.textContent = 'check_circle'; return c; }));
  }
  tidy(root);
  const btns = $$(root, 'button');
  const rec = btns.find((b) => /Чек/.test(b.textContent)); if (rec) rec.onclick = () => window.print();
  const ext = btns.find((b) => /Продлить/.test(b.textContent));
  if (ext) { if (!pk?.until || pk.extended) { ext.disabled = true; ext.classList.add('opacity-50'); } else ext.onclick = async () => { const { data: u } = await supabase.rpc('extend_pickup', { p_order: o.id }); if (!u) return toast('Продление недоступно'); toast('Хранение продлено на 2 дня'); window.dispatchEvent(new Event('hashchange')); }; }
}

const KIND = { exchange: 'обмена', return: 'возврата' };
const RS = { requested: 'Ожидает сдачи в постамат', approved: 'Одобрена, сдайте товар', rejected: 'Отклонена продавцом', received: 'Товар получен продавцом', refunded: 'Завершена', dispute: 'Спор', cancelled: 'Отменена вами' };
const DONE = { requested: 1, approved: 2, received: 3, refunded: 4, rejected: 1, dispute: 3, cancelled: 1 };

export async function hydrateReturnStatus(root) {
  const user = await getUser(); if (!user) return gate(root, 'Войдите, чтобы увидеть заявку');
  const id = param('id');
  let q = supabase.from('returns').select('id,kind,status,reason,comment,qr_code,created_at,order_items(name,price,qty,order_id,products(image))').eq('user_id', user.id);
  q = id ? q.eq('id', id) : q.order('created_at', { ascending: false }).limit(1);
  const [{ data }, { data: pa }] = await Promise.all([q, supabase.from('addresses').select('title,city,street').eq('kind', 'postomat').order('is_default', { ascending: false }).limit(1)]);
  const r = Array.isArray(data) ? data[0] : data; if (!r) return none(root, 'Заявок на возврат пока нет');
  const it = r.order_items ?? {}, post = pa?.[0], ex = r.kind === 'exchange', open = ['requested', 'approved'].includes(r.status);
  const due = new Date(new Date(r.created_at).getTime() + 5 * 864e5);
  const note = (r.comment ?? '').replace(/^Способ:[^.]*\.?\s*/, '').trim();
  const code = r.qr_code.slice(0, 8).toUpperCase();
  $$(root, 'button[id*="rs-tab"]').forEach((b) => b.parentElement.remove());
  const steps = [['check_circle', 'Заявка создана', dt(r.created_at), dm(r.created_at)], ['qr_code_2', 'Сдача в постамат', `До ${dmy(due)}`, `До ${dm(due)}`], ['fact_check', 'Проверка товара', '1–2 дня', '1–2 дня'], ex ? ['local_shipping', 'Отправка замены', 'Курьером', 'Курьером'] : ['payments', 'Возврат средств', '1–3 рабочих дня', '1–3 дня']];
  const th = $$(root, 'h2').find((x) => /^(Статус|Этапы) (обмена|возврата)/.test(x.textContent));
  if (th) {
    th.textContent = th.textContent.replace(/обмена|возврата/, KIND[r.kind]);
    const box = th.nextElementSibling, tpl = box.children[0], mobile = !/\d{4}/.test(tpl.textContent) && false;
    box.replaceChildren(...steps.map(([ic, name, full, short], i) => {
      const c = tpl.cloneNode(true), l = L(c), icon = c.querySelector('.material-symbols-outlined');
      if (icon) icon.textContent = i < (DONE[r.status] ?? 1) ? 'check_circle' : ic;
      l[0].textContent = name; l[1].textContent = /\.\d\d$|До \d\d\.\d\d$/.test(l[1]?.textContent ?? '') || document.body.clientWidth < 900 ? short : full; return c;
    }));
  }
  const h1 = root.querySelector('h1'); if (h1) h1.textContent = `Заявка на ${ex ? 'обмен' : 'возврат'}`;
  const clone = (n, t) => { n.textContent = t; };
  for (const n of leaves(root)) {
    const t = n.textContent.trim();
    if (/^№ (EXC|RET)-/.test(t)) clone(n, `№ ${ex ? 'EXC' : 'RET'}-${r.id.slice(0, 5).toUpperCase()}`);
    else if (/^Ожидает сдачи|^Одобрена|^Отклонена|^Спор/.test(t) && n.tagName === 'SPAN') clone(n, RS[r.status]);
    else if (/^Заявка № /.test(t)) clone(n, `Заявка № ${r.id.slice(0, 5).toUpperCase()}`);
    else if (/^(Товар к|Товар для) /.test(t)) clone(n, ex ? 'Товар к обмену' : 'Товар к возврату');
    else if (/^Причина:/.test(t)) clone(n, `Причина: ${r.reason ?? '—'} • Заказ № SM-${it.order_id}`);
    else if (/₸ • Заказ №/.test(t)) clone(n, `${fmt(it.price * it.qty)} ₸ • Заказ № SM-${it.order_id}`);
    else if (PRICE.test(t) && !/^0\s?₸$/.test(t)) clone(n, `${fmt(it.price * it.qty)} ₸`);
    else if (n.id.includes('rs-footer-title')) clone(n, ex ? 'Доставка замены курьером' : 'Возврат средств на карту оплаты');
    else if (n.id.includes('rs-footer-sub')) clone(n, ex ? 'Отправим новый товар сразу после проверки сданного экземпляра' : 'Деньги вернутся после проверки товара продавцом');
    else if (n.id.includes('rs-qr-eyebrow')) clone(n, /ОБМЕН •|ВОЗВРАТ •/.test(t) ? `${ex ? 'ОБМЕН' : 'ВОЗВРАТ'} • СДАЧА ДО ${dm(due)}` : `QR-КОД ДЛЯ СДАЧИ ТОВАРА НА ${ex ? 'ОБМЕН' : 'ВОЗВРАТ'}`);
    else if (/^Постамат № \d+ •/.test(t)) clone(n, post ? `${post.title} • ${post.street}` : 'Постамат не выбран');
    else if (n.tagName === 'H2' && /^Постамат № \d+$/.test(t)) clone(n, post?.title ?? 'Постамат не выбран');
    else if (/^г\. |^Алматы/.test(t)) clone(n, post ? `${post.city}, ${post.street}` : 'Добавьте постамат в разделе «Адреса»');
    else if (/^\d{3}-\d{3}$/.test(t)) { clone(n, open ? `${code.slice(0, 4)}-${code.slice(4)}` : '—'); if (open) qr(n.parentElement.previousElementSibling, `RET:${r.qr_code}`); }
    else if (/^Обмен на:|^Замена:/.test(t)) clone(n, `${/^Замена/.test(t) ? 'Замена' : 'Обмен на'}: ${note || 'уточняется'}`);
    else if (/^Продавец:.*В наличии|^Доплата/.test(t)) n.remove();
  }
  $$(root, '[id*="exchange-target"]').forEach((e) => { if (!ex || !note) e.remove(); });
  $$(root, '[id*="exchange-target"] > span').forEach((s) => PRICE.test(s.textContent.trim()) && s.remove());
  const im = $$(root, 'main img')[0]; if (im) { im.src = img(it.products?.image); im.alt = it.name ?? ''; }
  $$(root, 'span').filter((s) => !s.children.length && s.textContent.trim() === it.name).length || $$(root, 'span').filter((s) => /^Фен |^Смартфон|Dyson/.test(s.textContent.trim()) && !s.children.length).forEach((s) => (s.textContent = it.name ?? ''));
  const cancel = $$(root, 'button[id*="rs-cancel-btn"]')[0];
  if (cancel) { if (r.status !== 'requested') cancel.remove(); else { cancel.textContent = `Отменить ${ex ? 'обмен' : 'возврат'}`; cancel.onclick = async () => { if (!confirm('Отменить заявку?')) return; const { data: ok } = await supabase.rpc('cancel_return', { p_id: r.id }); ok ? (toast('Заявка отменена'), window.dispatchEvent(new Event('hashchange'))) : toast('Нельзя отменить заявку'); }; } }
  tidy(root);
}
