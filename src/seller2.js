import { supabase } from './supabase.js';
import { fmt, PRICE, img, leaves, $$, empty, toast, L } from './ui.js';
import { ctx } from './seller.js';

const MOBILE = () => !matchMedia('(min-width: 900px)').matches;
const dmy = (d) => new Date(d).toLocaleDateString('ru-RU');
const reload = () => window.dispatchEvent(new Event('hashchange'));
const tags = (root, map) => $$(root, 'button').forEach((b) => { const m = b.textContent.trim().match(/^(.*?) \(\d+\)$/); if (m && map[m[1]] !== undefined) b.textContent = `${m[1]} (${map[m[1]]})`; });
const names = async (ids) => { const u = [...new Set(ids)].filter(Boolean); if (!u.length) return {}; const { data } = await supabase.from('profiles').select('id,full_name'); return Object.fromEntries((data ?? []).filter((p) => u.includes(p.id)).map((p) => [p.id, (p.full_name?.trim().split(/\s+/).map((w, i) => (i ? w[0] + '.' : w)).join(' ')) || 'Покупатель'])); };
const filterBy = (root, box, pred) => $$(box, ':scope > article').forEach((a) => { a.hidden = !pred(a); });
const setActive = (root, btn, row) => { const on = row.querySelector('button').className; };

// ---------- Отзывы ----------
export async function hydrateSellerReviews(root) {
  const c = await ctx(root, 'reviews'); if (!c) return;
  const { data, error } = await supabase.from('reviews').select('*,products!inner(name,image,offers!inner(seller_id))').eq('products.offers.seller_id', c.seller.id).order('created_at', { ascending: false });
  if (error) return;
  const rs = data ?? [], pub = rs.filter((r) => r.status === 'published'), avg = pub.length ? pub.reduce((s, r) => s + r.rating, 0) / pub.length : 0;
  const waiting = rs.filter((r) => r.status === 'pending' || (r.status === 'published' && !r.seller_reply));
  const hrs = rs.filter((r) => r.replied_at).map((r) => (new Date(r.replied_at) - new Date(r.created_at)) / 36e5);
  if (MOBILE()) { const k = leaves($$(root, 'main section')[0]).filter((x) => x.textContent.trim()); k[1].textContent = `${avg.toFixed(1)} из 5`; k[2].textContent = `${waiting.length} без ответа`; k[3].textContent = `Всего ${pub.length} отзывов`; }
  else for (const n of leaves(root)) {
    const t = n.textContent.trim();
    if (n.tagName === 'H1' && /из 5/.test(t)) n.textContent = `${avg.toFixed(1)} из 5`;
    else if (/^На основе/.test(t)) n.textContent = `На основе ${pub.length} опубликованных отзывов`;
    else if (/^Среднее время ответа/.test(t)) hrs.length ? (n.textContent = `Среднее время ответа: ${(hrs.reduce((a, b) => a + b, 0) / hrs.length).toFixed(1)} ч`) : n.remove();
    else if (/^\d+$/.test(t) && n.previousElementSibling?.textContent.trim() === 'ОЖИДАЮТ ОТВЕТА') n.textContent = waiting.length;
    else if (/^\d+$/.test(t) && n.previousElementSibling?.textContent.trim() === 'ОТЗЫВЫ С ФОТО') n.textContent = rs.filter((r) => r.photos?.length).length;
  }
  const arts = $$(root, 'article'); if (!arts.length) return;
  const box = arts[0].parentElement, pend = arts.find((a) => a.querySelector('textarea')) ?? arts[0], done = arts.find((a) => !a.querySelector('textarea')) ?? pend;
  const who = await names(rs.map((r) => r.user_id));
  const STATUS = (r) => (r.status === 'pending' ? 'На модерации' : r.status === 'rejected' ? 'Отклонён' : r.seller_reply ? 'Ответ опубликован' : 'Ожидает ответа');
  const mk = (r) => {
    const a = (r.seller_reply ? done : pend).cloneNode(true), l = L(a);
    $$(a, 'img').forEach((x, i) => (i === 0 ? ((x.src = img(r.products?.image)), (x.alt = r.products?.name ?? '')) : x.closest('div')?.remove()));
    l[0].textContent = r.products?.name ?? ''; l[1].textContent = `${r.author_name || who[r.user_id] || 'Покупатель'} • ${dmy(r.created_at)}`;
    $$(a, 'span').filter((s) => s.textContent.trim() === 'star').forEach((s, i) => (s.style.fontVariationSettings = `'FILL' ${i < r.rating ? 1 : 0}`));
    const st = l.find((x) => /^(Ожидает ответа|Ответ опубликован)$/.test(x.textContent.trim())); if (st) st.textContent = STATUS(r);
    const p = a.querySelector(':scope > p'); if (p) p.textContent = [r.pros && `Достоинства: ${r.pros}`, r.cons && `Недостатки: ${r.cons}`, r.body].filter(Boolean).join('\n') || '—';
    if (r.seller_reply) { const rp = $$(a, 'p').pop(); rp.textContent = r.seller_reply; const h = L(rp.parentElement).find((x) => /^Ответ магазина/.test(x.textContent.trim())); if (h) h.textContent = `Ответ магазина • ${dmy(r.replied_at)}`; }
    else {
      const ta = a.querySelector('textarea'); ta.value = '';
      if (r.status === 'rejected') ta.closest('div').parentElement.remove();
      else {
        const [tpl, pub] = [$$(a, 'button').find((b) => /шаблон/.test(b.textContent)), $$(a, 'button').find((b) => /Опубликовать ответ/.test(b.textContent))];
        const nm = r.author_name || who[r.user_id] || 'покупатель';
        tpl.onclick = (e) => { e.preventDefault(); ta.value = `Здравствуйте, ${nm.split(' ')[0]}! Благодарим за отзыв о ${r.products?.name ?? 'товаре'}. Будем рады видеть вас снова в «${c.seller.name}».`; };
        pub.onclick = async (e) => { e.preventDefault(); const text = ta.value.trim(); if (text.length < 3) return toast('Напишите ответ');
          const { error: er } = await supabase.from('reviews').update({ seller_reply: text, replied_at: new Date().toISOString(), status: r.status === 'pending' ? 'published' : r.status }).eq('id', r.id);
          er ? toast('Не удалось опубликовать') : (toast('Ответ опубликован'), reload()); };
        if (r.status === 'pending') { const rej = tpl.cloneNode(true); rej.textContent = 'Отклонить отзыв'; rej.onclick = async (e) => { e.preventDefault(); const { error: er } = await supabase.from('reviews').update({ status: 'rejected' }).eq('id', r.id); er ? toast('Не удалось отклонить') : (toast('Отзыв отклонён'), reload()); }; tpl.after(rej); }
      }
    }
    a.dataset.rating = r.rating; a.dataset.photos = r.photos?.length ?? 0; a.dataset.waiting = !r.seller_reply && r.status !== 'rejected' ? 1 : 0;
    return a;
  };
  const mkM = (r) => {
    const a = (r.seller_reply ? done : pend).cloneNode(true), l = L(a), nm = r.author_name || who[r.user_id] || 'покупатель';
    l[0].textContent = `${nm} • ${r.rating} ★`; l[1].textContent = r.status === 'pending' ? 'На модерации' : r.status === 'rejected' ? 'Отклонён' : r.seller_reply ? 'Отвечено' : 'Без ответа';
    l[2].textContent = `${r.products?.name ?? ''} • ${dmy(r.created_at)}`;
    const p = a.querySelector(':scope > p'); if (p) p.textContent = [r.pros && `Достоинства: ${r.pros}`, r.cons && `Недостатки: ${r.cons}`, r.body].filter(Boolean).join(' ') || '—';
    if (r.seller_reply) { const rl = L(a); rl[rl.length - 1].textContent = r.seller_reply; }
    else {
      const ta = a.querySelector('textarea'), pub = a.querySelector('button'); ta.value = '';
      if (r.status === 'rejected') { ta.remove(); pub.remove(); }
      else {
        pub.onclick = async (e) => { e.preventDefault(); const text = ta.value.trim(); if (text.length < 3) return toast('Напишите ответ');
          const { error: er } = await supabase.from('reviews').update({ seller_reply: text, replied_at: new Date().toISOString(), status: r.status === 'pending' ? 'published' : r.status }).eq('id', r.id);
          er ? toast('Не удалось опубликовать') : (toast('Ответ опубликован'), reload()); };
        if (r.status === 'pending') { const rej = pub.cloneNode(true); rej.textContent = 'Отклонить отзыв'; rej.onclick = async (e) => { e.preventDefault(); const { error: er } = await supabase.from('reviews').update({ status: 'rejected' }).eq('id', r.id); er ? toast('Не удалось отклонить') : (toast('Отзыв отклонён'), reload()); }; pub.after(rej); }
      }
    }
    a.dataset.rating = r.rating; a.dataset.photos = r.photos?.length ?? 0; a.dataset.waiting = !r.seller_reply && r.status !== 'rejected' ? 1 : 0; return a;
  };
  box.replaceChildren(...(rs.length ? rs.map(MOBILE() ? mkM : mk) : [empty('Отзывов о ваших товарах пока нет')]));
  const cnt = { 'Без ответа': waiting.length, 'Все отзывы': rs.length, 'С фото': rs.filter((r) => r.photos?.length).length, 'Оценка 1–3 ★': rs.filter((r) => r.rating <= 3).length };
  tags(root, { ...cnt, 'Все': rs.length });
  $$(root, 'button').forEach((b) => { const k = b.textContent.trim().replace(/ \(\d+\)$/, ''); const f = { 'Без ответа': (a) => a.dataset.waiting === '1', 'Все отзывы': () => true, 'Все': () => true, 'С фото': (a) => Number(a.dataset.photos) > 0, 'Оценка 1–3 ★': (a) => Number(a.dataset.rating) <= 3 }[k]; if (f) b.onclick = () => filterBy(root, box, f); });
}

// ---------- Возвраты и споры ----------
const RSTAT = { requested: 'Ожидает решения', approved: 'Одобрен, ждём товар', rejected: 'Отклонён', received: 'Товар получен', refunded: 'Завершён', dispute: 'Спор на рассмотрении', cancelled: 'Отменён покупателем' };
export async function hydrateSellerReturns(root) {
  const c = await ctx(root, 'returns'); if (!c) return;
  const { data, error } = await supabase.from('returns').select('id,kind,status,reason,comment,seller_comment,created_at,user_id,order_items!inner(name,price,qty,order_id,seller_id,products(image))').eq('order_items.seller_id', c.seller.id).order('created_at', { ascending: false });
  if (error) return;
  const rs = data ?? [], who = await names(rs.map((r) => r.user_id));
  const n = (f) => rs.filter(f).length, month = Date.now() - 30 * 864e5;
  const kp = leaves($$(root, 'main section')[0]).filter((x) => x.textContent.trim());
  if (MOBILE()) { kp[1].textContent = `${n((r) => r.status === 'requested')} заявок`; kp[2].textContent = `${n((r) => r.status === 'dispute')} споров`; kp[3].textContent = `Решено за месяц: ${n((r) => ['approved', 'received', 'refunded', 'rejected'].includes(r.status) && +new Date(r.created_at) > month)}`; }
  else if (kp.length >= 9) { kp[1].textContent = n((r) => r.status === 'requested'); kp[4].textContent = n((r) => r.status === 'dispute'); kp[7].textContent = n((r) => ['approved', 'received', 'refunded', 'rejected'].includes(r.status) && +new Date(r.created_at) > month); kp[8].remove(); }
  const list = root.querySelector('#return-list, #m-return-list') ?? $$(root, 'article')[0]?.parentElement; if (!list) return;
  const tpl = $$(list, 'article').find((a) => a.querySelector('textarea') && a.querySelector('button')) ?? $$(list, 'article')[0];
  const mk = (r) => {
    const a = tpl.cloneNode(true), it = r.order_items, ex = r.kind === 'exchange', l = L(a), mob = MOBILE();
    const im = a.querySelector('img'); if (im) { im.src = img(it.products?.image); im.alt = it.name; }
    $$(a, 'div').filter((d) => d.querySelectorAll(':scope > img').length > 0 && !d.querySelector('textarea') && !d.contains(im)).forEach((d) => d.remove());
    const idt = `${ex ? 'EXC' : 'RET'}-${r.id.slice(0, 6).toUpperCase()}`, buyer = who[r.user_id] ?? 'Покупатель';
    if (mob) {
      l[0].textContent = idt; l[1].textContent = RSTAT[r.status]; l[2].textContent = `${ex ? 'Обмен: ' : ''}${it.name}`;
      l[3].textContent = `${buyer} • ${fmt(it.price * it.qty)} ₸ • ${dmy(r.created_at)}`;
      const rl = l.find((x) => /^Причина:/.test(x.textContent.trim())); if (rl) rl.textContent = `Причина: ${r.reason ?? '—'}`;
      const cp = a.querySelector('p'); if (cp) cp.textContent = (r.comment ?? '').trim() || 'Без комментария';
    } else {
      l[0].textContent = idt; l[1].textContent = `${ex ? 'Обмен: ' : ''}${it.name}`;
      l[2].textContent = `${buyer} • ${dmy(r.created_at)} • Заказ № SM-${it.order_id} • ${fmt(it.price * it.qty)} ₸`;
      for (const x of L(a)) { const t = x.textContent.trim(); if (/^Ожидает решения/.test(t)) x.textContent = RSTAT[r.status]; else if (/^Фото прикреплены|фото прикреплены/.test(t)) x.remove(); }
      const rl = L(a).find((x) => /^Причина возврата/.test(x.textContent.trim())); if (rl) rl.nextElementSibling.textContent = r.reason ?? '—';
      const cp = $$(a, 'p')[0]; if (cp) cp.textContent = (r.comment ?? '').trim() || 'Без комментария';
    }
    const ta = a.querySelector('textarea'), btns = $$(a, 'button');
    const act = async (status) => { const { error: er } = await supabase.from('returns').update({ status, seller_comment: ta?.value.trim() || null }).eq('id', r.id); er ? toast('Не удалось обновить заявку') : (toast('Статус обновлён'), reload()); };
    if (!btns.length) { a.dataset.status = r.status; a.dataset.kind = r.kind; return a; }
    const [rej, ok] = btns.length > 1 ? btns.slice(-2) : [btns[0], btns[0]]; const row = ok.parentElement;
    if (r.status === 'requested') { rej.textContent = ex ? 'Отклонить обмен' : 'Отклонить заявку'; ok.textContent = ex ? 'Одобрить обмен' : 'Одобрить возврат'; rej.onclick = (e) => { e.preventDefault(); act('rejected'); }; ok.onclick = (e) => { e.preventDefault(); act('approved'); }; }
    else if (r.status === 'approved') { rej.remove(); ok.textContent = 'Товар получен'; ok.onclick = (e) => { e.preventDefault(); act('received'); }; ta && (ta.value = r.seller_comment ?? ''); }
    else if (r.status === 'received') { rej.remove(); ok.textContent = ex ? 'Обмен выполнен' : 'Вернуть деньги покупателю'; ok.onclick = (e) => { e.preventDefault(); act('refunded'); }; }
    else { row.remove(); if (ta) { ta.value = r.seller_comment ?? ''; ta.disabled = true; } }
    a.dataset.status = r.status; a.dataset.kind = r.kind; return a;
  };
  list.replaceChildren(...(rs.length ? rs.map(mk) : [empty('Заявок на возврат пока нет')]));
  tags(root, { 'Все': rs.length, 'Новые': n((r) => r.status === 'requested'), 'Одобрено': n((r) => ['approved', 'received', 'refunded'].includes(r.status)), 'Все заявки': rs.length, 'Требуют решения': n((r) => r.status === 'requested'), 'Обмен': n((r) => r.kind === 'exchange'), 'Споры': n((r) => r.status === 'dispute'), 'Одобренные': n((r) => ['approved', 'received', 'refunded'].includes(r.status)) });
  const F = { 'Все': () => true, 'Новые': (a) => a.dataset.status === 'requested', 'Одобрено': (a) => ['approved', 'received', 'refunded'].includes(a.dataset.status), 'Все заявки': () => true, 'Требуют решения': (a) => a.dataset.status === 'requested', 'Обмен': (a) => a.dataset.kind === 'exchange', 'Споры': (a) => a.dataset.status === 'dispute', 'Одобренные': (a) => ['approved', 'received', 'refunded'].includes(a.dataset.status) };
  $$(root, '#return-filters button, #m-return-filters button').forEach((b) => { const f = F[b.textContent.trim().replace(/ \(\d+\)$/, '')]; if (f) b.onclick = () => filterBy(root, list, f); });
}

// ---------- Акции и промокоды ----------
const PST = (p) => (!p.active ? 'Приостановлен' : p.starts_at && new Date(p.starts_at) > new Date() ? 'Запланирован' : p.ends_at && new Date(p.ends_at) < new Date() ? 'Завершён' : 'Активен');
const num = (v) => Number(String(v ?? '').replace(/\D/g, '')) || 0;
export async function hydrateSellerPromos(root) {
  const c = await ctx(root, 'promos'); if (!c) return;
  const [{ data, error }, { data: offs }] = await Promise.all([
    supabase.from('promos').select('*,products(name,image)').eq('seller_id', c.seller.id).order('ends_at', { ascending: false }),
    supabase.from('offers').select('product_id,price,products(name)').eq('seller_id', c.seller.id)
  ]);
  if (error) return;
  const ps = data ?? [], act = ps.filter((p) => PST(p) === 'Активен');
  const kp = leaves($$(root, 'main section')[0]).filter((x) => x.textContent.trim());
  if (MOBILE()) { kp[1].textContent = `${act.length} кампаний`; kp[2].remove(); kp[3].textContent = `${ps.reduce((s, p) => s + p.used_count, 0)} активаций`; }
  else { kp[1].textContent = act.length; kp[4].textContent = ps.reduce((s, p) => s + p.used_count, 0); kp[5].textContent = 'За всё время'; kp[7].textContent = '—'; kp[8].textContent = 'Выручка по акциям пока не считается'; }
  const list = root.querySelector('#promo-list, #m-promo-list'), arts = $$(list, 'article');
  const T = { promo: arts.find((a) => !a.querySelector('img')), discount: arts.find((a) => a.querySelector('img') && /Скидка −/.test(a.textContent)), installment: arts.find((a) => a.querySelector('img') && /0-0-24/.test(a.textContent)) };
  T.promo ??= arts[0]; T.discount ??= T.promo; T.installment ??= T.promo;
  const mk = (p) => {
    const a = T[p.kind].cloneNode(true), l = L(a), st = PST(p), im = a.querySelector('img');
    if (MOBILE()) {
      const v = p.discount_percent ? `${p.discount_percent}%` : p.discount_amount ? `${fmt(p.discount_amount)} ₸` : '';
      if (im) { im.src = img(p.products?.image); im.alt = p.products?.name ?? ''; }
      if (p.kind === 'discount') { l[0].textContent = `СКИДКА ${p.discount_percent ? '−' + p.discount_percent + '%' : v}`; l[2].textContent = p.products?.name ?? ''; l[3].textContent = p.ends_at ? `до ${dmy(p.ends_at)}` : 'без срока'; }
      else { l[0].textContent = p.kind === 'installment' ? '0-0-24' : p.code ?? ''; l[2].textContent = p.kind === 'installment' ? (p.products?.name ?? 'Все товары') : `Скидка ${v}${p.title ? ' ' + p.title : ''}`; l[3].textContent = `${p.ends_at ? `До ${dmy(p.ends_at)}` : 'Без срока'} • ${p.used_count}${p.usage_limit ? ` / ${p.usage_limit}` : ''} активаций`; }
      l[1].textContent = st;
      const tg = document.createElement('button'); tg.type = 'button'; tg.className = 'text-secondary font-label text-label-md self-start'; tg.textContent = p.active ? 'Приостановить' : 'Возобновить';
      tg.onclick = async () => { const { error: er } = await supabase.from('promos').update({ active: !p.active }).eq('id', p.id); er ? toast('Не удалось изменить') : reload(); };
      a.appendChild(tg); a.dataset.kind = p.kind; return a;
    }
    if (im) { im.src = img(p.products?.image); im.alt = p.products?.name ?? ''; }
    const val = p.discount_percent ? `${p.discount_percent}%` : p.discount_amount ? `${fmt(p.discount_amount)} ₸` : '';
    if (p.kind === 'promo') { l[0].textContent = p.code ?? ''; l[1].textContent = `Скидка ${val}${p.title ? ` — ${p.title}` : ''}`; l[2].textContent = `${p.ends_at ? `Действует до ${dmy(p.ends_at)}` : 'Без срока'} • Использовано ${p.used_count}${p.usage_limit ? ` из ${p.usage_limit}` : ''} раз`; }
    else if (p.kind === 'discount') { l[0].textContent = `Скидка ${val} на ${p.products?.name ?? 'товар'}`; l[1].textContent = p.ends_at ? `До ${dmy(p.ends_at)}` : 'Без срока'; }
    else { l[0].textContent = '0-0-24'; l[1].textContent = p.products?.name ?? 'Все товары'; l[2].textContent = p.ends_at ? `До ${dmy(p.ends_at)}` : 'Без срока'; }
    const s = l.find((x) => /^(Активен|Активна|Запланирован)$/.test(x.textContent.trim())); if (s) s.textContent = st;
    const m = l.find((x) => /^Минимальный заказ|^Продано по акции/.test(x.textContent.trim())); if (m) p.kind === 'promo' ? (m.textContent = `Минимальный заказ: ${fmt(p.min_order)} ₸`) : m.remove();
    const b = $$(a, 'button')[0]; if (b) { b.textContent = p.active ? 'Приостановить' : 'Возобновить'; b.onclick = async () => { const { error: er } = await supabase.from('promos').update({ active: !p.active }).eq('id', p.id); er ? toast('Не удалось изменить') : reload(); }; }
    a.dataset.kind = p.kind; return a;
  };
  list.replaceChildren(...(ps.length ? ps.map(mk) : [empty('Акций пока нет. Создайте первую справа')]));
  tags(root, { 'Все': ps.length, 'Промокоды': ps.filter((p) => p.kind === 'promo').length, 'Скидки': ps.filter((p) => p.kind === 'discount').length, 'Рассрочка 0-0-24': ps.filter((p) => p.kind === 'installment').length });
  const K = { 'Все': () => true, 'Промокоды': (a) => a.dataset.kind === 'promo', 'Скидки': (a) => a.dataset.kind === 'discount', 'Рассрочка 0-0-24': (a) => a.dataset.kind === 'installment' };
  $$(root, '#promo-filters button, #m-promo-filters button').forEach((b) => { const f = K[b.textContent.trim().replace(/ \(\d+\)$/, '')]; if (f) b.onclick = () => filterBy(root, list, f); });

  // форма создания
  if (MOBILE()) {
    const f = $$(root, 'main section').find((s) => /Новый промокод/.test(s.textContent)), [ci, vi] = $$(f, 'input'), go = f.querySelector('button');
    ci.value = ''; ci.placeholder = 'Код (например, WINTER)'; vi.value = ''; vi.placeholder = '10% или 5000';
    go.onclick = async (e) => { e.preventDefault(); const code = ci.value.trim().toUpperCase(), val = vi.value.trim(); if (!code || !num(val)) return toast('Введите код и размер скидки');
      const { error: er } = await supabase.from('promos').insert({ seller_id: c.seller.id, kind: 'promo', code, [/%/.test(val) ? 'discount_percent' : 'discount_amount']: num(val) }); er ? toast('Не удалось создать') : (toast('Промокод создан'), reload()); };
    return;
  }
  const $ = (id) => root.querySelector('#' + id), type = $('promo-type');
  const uniq = [...new Map((offs ?? []).map((o) => [o.product_id, o])).values()];
  const pr = document.createElement('select'); pr.className = type.className; pr.hidden = true;
  pr.innerHTML = uniq.map((o) => `<option value="${o.product_id}">${o.products?.name ?? ''}</option>`).join('') || '<option value="">Сначала добавьте товар</option>';
  type.parentElement.after(Object.assign(document.createElement('div'), { className: type.parentElement.className })); type.parentElement.nextElementSibling.append(pr);
  const kind = () => ({ 'Промокод на скидку': 'promo', 'Скидка на товар': 'discount', 'Рассрочка 0-0-24': 'installment' }[type.value] ?? 'promo');
  type.onchange = () => { pr.parentElement.hidden = pr.hidden = kind() === 'promo'; };
  type.onchange();
  [['promo-code', 'Код или название'], ['promo-value', '10% или 5000'], ['promo-limit', '0 — без лимита'], ['promo-dates', 'ДД.ММ.ГГГГ — ДД.ММ.ГГГГ']].forEach(([id, ph]) => { $(id).value = ''; $(id).placeholder = ph; });
  const parseD = (s) => { const m = s.match(/(\d{2})\.(\d{2})\.(\d{4})/g) ?? []; const f = (x) => x && `${x.slice(6)}-${x.slice(3, 5)}-${x.slice(0, 2)}`; return [f(m[0]), f(m[1])]; };
  const create = $$(root, 'aside button').find((b) => /^Создать|^Запустить|^Опубликовать/.test(b.textContent.trim()));
  if (create) create.onclick = async (e) => {
    e.preventDefault(); const k = kind(), code = $('promo-code').value.trim(), val = $('promo-value').value.trim(), [from, to] = parseD($('promo-dates').value);
    if (!code) return toast('Введите код или название'); if (!num(val)) return toast('Укажите размер скидки');
    if (k !== 'promo' && !pr.value) return toast('Выберите товар');
    const row = { seller_id: c.seller.id, kind: k, code: k === 'promo' ? code.toUpperCase() : null, title: k === 'promo' ? null : code, usage_limit: num($('promo-limit').value) || null, starts_at: from ?? null, ends_at: to ?? null, product_id: k === 'promo' ? null : pr.value, [/%/.test(val) ? 'discount_percent' : 'discount_amount']: num(val) };
    if (k === 'installment') { row.discount_percent = null; row.discount_amount = null; }
    const { error: er } = await supabase.from('promos').insert(row); er ? toast('Не удалось создать акцию') : (toast('Акция создана'), reload());
  };
}
