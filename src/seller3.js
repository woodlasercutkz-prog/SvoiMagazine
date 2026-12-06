import QRCode from 'qrcode';
import { supabase } from './supabase.js';
import { fmt, img, leaves, $$, empty, toast, modal, esc, L } from './ui.js';
import { ctx } from './seller.js';

const MOBILE = () => !matchMedia('(min-width: 900px)').matches;
const dmy = (d) => new Date(d).toLocaleDateString('ru-RU');
const dmyhm = (d) => new Date(d).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const reload = () => window.dispatchEvent(new Event('hashchange'));
const tags = (root, map) => $$(root, 'button').forEach((b) => { const m = b.textContent.trim().match(/^(.*?) \(\d+\)$/); if (m && map[m[1]] !== undefined) b.textContent = `${m[1]} (${map[m[1]]})`; });
const filters = (root, box, sel, F, key) => $$(root, sel).forEach((b) => { const f = F[b.textContent.trim().replace(/ \(\d+\)$/, '')]; if (f) b.onclick = () => $$(box, ':scope > article').forEach((a) => { a.hidden = !f(a); }); });
const one = (d) => (Array.isArray(d) ? d[0] : d);

// ---------- Настройки магазина ----------
export async function hydrateSellerSettings(root) {
  const c = await ctx(root, 'settings'); if (!c) return;
  const [{ data: sd }, { data: pd }] = await Promise.all([supabase.from('sellers').select('*').eq('id', c.seller.id).limit(1), supabase.from('seller_private').select('*').eq('seller_id', c.seller.id).limit(1)]);
  const S = { ...one(sd), ...one(pd) }; if (!S.id) return;
  const f = (id) => root.querySelector(`#${id},#m-${id}`);
  const map = { 'store-name': 'name', 'store-phone': 'contact_phone', 'store-address': 'warehouse_address', 'store-hours': 'work_hours', 'legal-name': 'legal_name', 'legal-bin': 'bin', 'bank-iban': 'iban', 'bank-bic': 'bank_info' };
  const ph = { 'store-name': 'Название магазина', 'store-phone': '+7 7XX XXX XX XX', 'store-address': 'Город, улица, дом', 'store-hours': 'Например: ежедневно, 09:00 – 21:00', 'legal-name': 'ТОО «Название»', 'legal-bin': '12 цифр', 'bank-iban': 'KZ + 18 символов', 'bank-bic': 'БИК и банк' };
  for (const [id, col] of Object.entries(map)) { const el = f(id); if (el) { el.value = S[col] ?? ''; el.placeholder = ph[id]; } }
  leaves(root).filter((n) => /^Проверено$/.test(n.textContent.trim())).forEach((n) => n.remove());
  const OPT = [[/рассрочк/i, 'installment'], [/Постамат/, 'postomat'], [/2FA/, 'twofa']];
  const boxes = $$(root, 'label').filter((l) => l.querySelector('input[type=checkbox]') && OPT.some(([re]) => re.test(l.textContent)))
    .map((l) => ({ key: OPT.find(([re]) => re.test(l.textContent))[1], el: l.querySelector('input') }));
  boxes.forEach(({ key, el }) => (el.checked = S.options?.[key] !== false));
  const btn = $$(root, 'button').find((b) => /^Сохранить/.test(b.textContent.trim())); if (!btn) return;
  $$(root, 'form').forEach((fm) => fm.addEventListener('submit', (e) => e.preventDefault()));
  btn.onclick = async (e) => {
    e.preventDefault(); const v = (id) => (f(id)?.value ?? '').trim() || null;
    if ((v('store-name') ?? '').length < 2) return toast('Введите название магазина');
    if (v('legal-bin') && !/^\d{12}$/.test(v('legal-bin'))) return toast('БИН / ИИН: 12 цифр');
    const iban = v('bank-iban')?.replace(/\s/g, '').toUpperCase() ?? null;
    if (iban && !/^KZ\d{2}[0-9A-Z]{16}$/.test(iban)) return toast('IBAN: KZ и 18 цифр или букв (20 символов)');
    const row = { name: v('store-name'), contact_phone: v('store-phone'), warehouse_address: v('store-address'), legal_name: v('legal-name'), options: Object.fromEntries(boxes.map(({ key, el }) => [key, el.checked])) };
    if (f('store-hours')) row.work_hours = v('store-hours');
    const priv = { seller_id: c.seller.id, bin: v('legal-bin'), iban }; if (f('bank-bic')) priv.bank_info = v('bank-bic');
    const { error } = await supabase.from('sellers').update(row).eq('id', c.seller.id);
    if (!error) { const { error: e2 } = await supabase.from('seller_private').upsert(priv, { onConflict: 'seller_id' }); if (e2) return toast('Реквизиты не сохранены'); }
    error ? toast('Не удалось сохранить') : toast('Настройки сохранены');
  };
}

// ---------- Логистика ----------
const SH = { packing: 'На сборке', ready: 'Готов к отгрузке', handed: 'Передан курьеру' };
export function printHtml(title, body) {
  const w = window.open('', '_blank', 'width=460,height=700'); if (!w) return toast('Разрешите всплывающие окна для печати');
  w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>body{font:14px sans-serif;margin:12px}.l{border:2px solid #000;padding:10px;width:100mm;margin-bottom:12px;page-break-after:always}h2{margin:0 0 6px}img{width:90px}</style>${body}<script>onload=()=>setTimeout(print,300)<\/script>`); w.document.close();
}
const label = async (s, what) => `<div class="l"><h2>Свой магазин</h2><div><b>Заказ:</b> SM-${s.order_id}</div><div><b>Товары:</b> ${esc(what)}</div><div><b>Назначение:</b> ${esc(s.dest || 'не указано')}</div><div><b>Получатель:</b> ${esc(s.recipient || '—')}</div><div><b>Трек:</b> ${esc(s.waybill)}</div><img alt="QR" src="${await QRCode.toDataURL(s.waybill, { margin: 1, width: 180 })}"></div>`;
const waybill = (s, what, seller) => `<div class="l" style="width:auto"><h2>Накладная ${esc(s.waybill)}</h2><div>Отправитель: ${esc(seller)}</div><div>Получатель: ${esc(s.recipient || '—')}</div><div>Назначение: ${esc(s.dest || 'не указано')}</div><div>Состав: ${esc(what)}</div><div>Перевозчик: ${esc(s.carrier || '—')}</div></div>`;

export async function hydrateSellerLogistics(root) {
  const c = await ctx(root, 'shipments'); if (!c) return;
  const [{ data: sh }, { data: its }, { data: sl }] = await Promise.all([
    supabase.from('shipments').select('*').eq('seller_id', c.seller.id).order('order_id', { ascending: false }),
    supabase.from('order_items').select('order_id,name,qty,products(image)').eq('seller_id', c.seller.id),
    supabase.from('sellers').select('warehouse_address').eq('id', c.seller.id).limit(1)
  ]);
  const ss = sh ?? [], wh = one(sl)?.warehouse_address, mob = MOBILE();
  const byOrder = {}; (its ?? []).forEach((i) => (byOrder[i.order_id] ??= []).push(i));
  const what = (s) => { const a = byOrder[s.order_id] ?? []; return a.length ? a[0].name + (a.length > 1 ? ` и ещё ${a.length - 1}` : '') : '—'; };
  const n = (st) => ss.filter((s) => s.status === st).length, week = ss.filter((s) => s.status === 'handed' && Date.now() - +new Date(s.handed_at) < 7 * 864e5).length;
  const kp = leaves($$(root, 'main section')[0]).filter((x) => x.textContent.trim());
  if (mob) { kp[1].textContent = `${n('packing') + n('ready')} заказов`; kp[2].textContent = wh ? `Склад: ${wh}` : 'Склад не указан'; kp[3].textContent = `Передано за неделю: ${week}`; }
  else { kp[1].textContent = n('packing') + n('ready'); kp[2].textContent = 'Ожидают сборки и передачи'; kp[4].textContent = '—'; kp[5].textContent = wh || 'Адрес склада не указан в настройках'; kp[7].textContent = week; kp[8].remove(); }
  const list = root.querySelector('#log-list, #m-log-list'), arts = $$(list, 'article');
  const T = {}; arts.forEach((a) => { const st = L(a).find((x) => /^(Готов к отгрузке|На сборке|Передан курьеру)$/.test(x.textContent.trim())); if (st) T[st.textContent.trim()] ??= a; });
  const aside = root.querySelector('aside');
  const showLabel = (s) => { if (!aside) return; for (const x of leaves(aside)) { const t = x.textContent.trim();
    if (/^ALA-/.test(t)) x.remove(); else if (/^(Постамат|Курьер|Алматы)/.test(t) || /^НАЗНАЧЕНИЕ$/.test(t) === false && /•/.test(t) && !/^Получатель/.test(t) && !/кг/.test(t)) x.textContent = s.dest || 'Адрес не указан';
    else if (/^Получатель:/.test(t)) x.textContent = `Получатель: ${s.recipient || '—'}`; else if (/^SM-\d+$/.test(t)) x.textContent = `SM-${s.order_id}`;
    else if (/кг/.test(t)) x.closest('div')?.parentElement?.remove(); else if (/^\*KZ/.test(t)) x.textContent = `*${s.waybill}*`; } };
  const act = async (id, patch) => { const { error } = await supabase.from('shipments').update(patch).eq('id', id); error ? toast('Не удалось обновить отгрузку') : (toast('Статус обновлён'), reload()); };
  const mk = (s) => {
    const a = (T[SH[s.status]] ?? arts[0]).cloneNode(true), l = L(a), id = l.findIndex((x) => /^SM-\d+$/.test(x.textContent.trim())), im = a.querySelector('img');
    if (im) { im.src = img(byOrder[s.order_id]?.[0]?.products?.image); im.alt = what(s); }
    const stat = l.find((x) => /^(Готов к отгрузке|На сборке|Передан курьеру)$/.test(x.textContent.trim())); stat.textContent = SH[s.status];
    const idLeaf = l[id >= 0 ? id : 0]; idLeaf.textContent = `SM-${s.order_id}`;
    const nameLeaf = mob ? l.filter((x) => x !== idLeaf && x !== stat && x.tagName !== 'BUTTON')[0] : l[id + 1], destLeaf = mob ? l.filter((x) => x !== idLeaf && x !== stat && x.tagName !== 'BUTTON')[1] : l[id + 2];
    if (nameLeaf) nameLeaf.textContent = what(s);
    if (destLeaf) destLeaf.textContent = mob ? `${s.dest || 'Адрес не указан'}${s.status === 'handed' ? ` • Акт № ${s.act_no ?? '—'}` : ''}` : `${s.dest || 'Адрес не указан'} • Получатель: ${s.recipient || '—'}`;
    const foot = l.find((x) => /^Трек:|^Отгрузить до|^Акт №/.test(x.textContent.trim())); if (foot) foot.textContent = s.status === 'handed' ? `Акт № ${s.act_no ?? '—'} • Передан ${s.handed_at ? dmyhm(s.handed_at) : ''}` : `Трек: ${s.waybill}`;
    l.filter((x) => /^В пути в постамат$/.test(x.textContent.trim())).forEach((x) => x.remove());
    const ck = a.querySelector('input[type=checkbox]'); if (ck) { ck.checked = s.status !== 'handed'; ck.disabled = s.status === 'handed'; }
    const b = $$(a, 'button');
    if (s.status === 'packing' && b[0]) b[0].onclick = (e) => { e.preventDefault(); act(s.id, { status: 'ready' }); };
    if (s.status === 'ready' && b.length >= 2) {
      b[0].onclick = (e) => { e.preventDefault(); printHtml('Накладная', waybill(s, what(s), c.seller.name)); };
      b[1].onclick = async (e) => { e.preventDefault(); printHtml('Этикетка', await label(s, what(s))); };
      const go = b[1].cloneNode(true); go.textContent = 'Передать курьеру'; go.onclick = (e) => { e.preventDefault(); act(s.id, { status: 'handed', act_no: `ACT-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${s.order_id}` }); }; b[1].after(go);
    }
    a.dataset.status = s.status; a.dataset.sid = s.id; a.onclick = (e) => { if (!e.target.closest('button,input')) showLabel(s); };
    return a;
  };
  list.replaceChildren(...(ss.length ? ss.map(mk) : [empty('Отгрузок пока нет')]));
  if (ss[0]) showLabel(ss[0]);
  tags(root, { 'Все отгрузки': ss.length, 'Все': ss.length, 'Готовы': n('ready'), 'На сборке': n('packing'), 'Сборка': n('packing'), 'Переданы': n('handed') });
  const F = { 'Все отгрузки': () => true, 'Все': () => true, 'Готовы': (a) => a.dataset.status === 'ready', 'На сборке': (a) => a.dataset.status === 'packing', 'Сборка': (a) => a.dataset.status === 'packing', 'Переданы': (a) => a.dataset.status === 'handed' };
  filters(root, list, '#log-filters button, #m-log-filters button', F);
  const sel = () => ss.filter((s) => $$(list, ':scope > article').find((a) => a.dataset.sid === s.id)?.querySelector('input[type=checkbox]')?.checked);
  const top = $$(root, 'button');
  const actBtn = top.find((b) => /^Сформировать акт/.test(b.textContent.trim())), prBtn = top.find((b) => /^Печать выбранных/.test(b.textContent.trim()));
  if (actBtn) actBtn.onclick = async (e) => { e.preventDefault(); const r = sel().filter((s) => s.status === 'ready'); if (!r.length) return toast('Выберите отгрузки со статусом «Готов к отгрузке»');
    const no = `ACT-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${r[0].order_id}`; const { error } = await supabase.from('shipments').update({ status: 'handed', act_no: no }).in('id', r.map((s) => s.id)); error ? toast('Не удалось сформировать акт') : (toast(`Акт ${no} сформирован`), reload()); };
  if (prBtn) prBtn.onclick = async (e) => { e.preventDefault(); const r = sel(); if (!r.length) return toast('Выберите отгрузки'); printHtml('Этикетки', (await Promise.all(r.map((s) => label(s, what(s))))).join('')); };
  const side = $$(root, 'aside button'); const cur = () => ss[0];
  if (side[0]) side[0].onclick = async (e) => { e.preventDefault(); if (cur()) printHtml('Этикетка', await label(cur(), what(cur()))); };
  if (side[1]) side[1].onclick = (e) => { e.preventDefault(); if (cur()) printHtml('Накладная', waybill(cur(), what(cur()), c.seller.name)); };
}

// ---------- Сотрудники ----------
const ROLE = { owner: 'Владелец', admin: 'Администратор', manager: 'Менеджер', logistics: 'Сборщик', accountant: 'Бухгалтер' };
const RIGHTS = { owner: 'полный доступ', admin: 'полный доступ', manager: 'заказы, каталог, отзывы, акции и возвраты', logistics: 'сборка заказов, печать этикеток и накладных ТТН', accountant: 'аналитика продаж, выплаты, акты сверки и реквизиты' };
const FROM = (t) => (/сборщ/i.test(t) ? 'logistics' : /бухг/i.test(t) ? 'accountant' : /админ/i.test(t) ? 'admin' : /менедж/i.test(t) ? 'manager' : null);
export async function hydrateSellerStaff(root) {
  const c = await ctx(root); if (!c) return;
  const [{ data: mem }, { data: inv }, { data: me }] = await Promise.all([
    supabase.from('seller_members').select('role,user_id,profiles(full_name,phone)').eq('seller_id', c.seller.id),
    supabase.from('staff_invites').select('*').eq('seller_id', c.seller.id),
    supabase.from('profiles').select('full_name,phone').eq('id', c.user.id).limit(1)
  ]);
  const rows = [...(c.owner ? [{ role: 'owner', user_id: c.user.id, profiles: one(me) }] : []), ...(mem ?? [])].map((m) => ({ ...m, kind: 'member' }))
    .concat((inv ?? []).map((i) => ({ kind: 'invite', role: i.role, phone: i.phone, created_at: i.created_at })));
  const mob = MOBILE(), act = rows.filter((r) => r.kind === 'member').length, pend = rows.length - act, roles = [...new Set(rows.map((r) => r.role))];
  const kp = leaves($$(root, 'main section')[0]).filter((x) => x.textContent.trim());
  if (mob) { kp[1].textContent = `${rows.length} сотрудников`; kp[2].textContent = `${roles.length} ролей`; }
  else { kp[1].textContent = rows.length; kp[2].textContent = `Активны: ${act} • Ожидает входа: ${pend}`; kp[4].textContent = `${roles.length} ролей`; kp[5].textContent = roles.map((r) => ROLE[r]).join(', ') || '—'; }
  const list = root.querySelector('#team-list, #m-team-list'), arts = $$(list, 'article');
  const tplA = arts.find((a) => !/Ожидает входа|Приглашён/.test(a.textContent)) ?? arts[0], tplI = arts.find((a) => /Ожидает входа|Приглашён/.test(a.textContent)) ?? arts[arts.length - 1];
  const mk = (r) => {
    const inviteRow = r.kind === 'invite', a = (inviteRow ? tplI : tplA).cloneNode(true), l = L(a), p = r.profiles ?? {}, phone = inviteRow ? r.phone : (p.phone ? (p.phone.startsWith('+') ? p.phone : `+${p.phone}`) : '—');
    const name = inviteRow ? phone : (p.full_name?.trim() || 'Сотрудник');
    if (mob) {
      l[0].textContent = name; l[1].textContent = inviteRow ? 'Приглашён' : ROLE[r.role]; l[2].textContent = inviteRow ? `${phone} • ${ROLE[r.role]}` : `${phone} • Активен`; if (!inviteRow && l[3]) l[3].textContent = RIGHTS[r.role];
    } else {
      l[0].textContent = inviteRow ? '+7' : name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase(); l[1].textContent = name; l[2].textContent = ROLE[r.role];
      l[3].textContent = inviteRow ? `Приглашение сохранено ${dmy(r.created_at)}` : phone; l[4].textContent = inviteRow ? 'Ожидает входа' : 'Активен'; if (!inviteRow && l[5]) l[5].textContent = `Права: ${RIGHTS[r.role]}`;
    }
    const b = a.querySelector('button');
    if (b) { if (inviteRow || r.role === 'owner' || !c.owner) b.remove(); else b.onclick = async (e) => { e.preventDefault(); const v = await modal('Роль сотрудника', [{ name: 'role', label: 'Менеджер, сборщик, бухгалтер или «удалить»', value: ROLE[r.role].toLowerCase(), required: true }], 'Сохранить', 'Права определяются ролью'); if (!v) return;
      const del = /удал/i.test(v.role), role = FROM(v.role); if (!del && !role) return toast('Неизвестная роль');
      const q = del ? supabase.from('seller_members').delete().match({ seller_id: c.seller.id, user_id: r.user_id }) : supabase.from('seller_members').update({ role }).match({ seller_id: c.seller.id, user_id: r.user_id });
      const { error } = await q; error ? toast('Не удалось сохранить') : (toast(del ? 'Сотрудник удалён' : 'Роль изменена'), reload()); }; }
    a.dataset.role = r.role; return a;
  };
  list.replaceChildren(...(rows.length ? rows.map(mk) : [empty('Сотрудников пока нет')]));
  const cnt = (k) => rows.filter((r) => r.role === k).length;
  tags(root, { 'Все': rows.length, 'Менеджеры': cnt('manager'), 'Сборщики': cnt('logistics'), 'Бухгалтер': cnt('accountant') });
  filters(root, list, '#team-filters button, #m-team-filters button', { 'Все': () => true, 'Менеджеры': (a) => a.dataset.role === 'manager', 'Сборщики': (a) => a.dataset.role === 'logistics', 'Бухгалтер': (a) => a.dataset.role === 'accountant' });
  const phoneEl = root.querySelector('#staff-phone') ?? $$(root, 'input').find((i) => /^\+7/.test(i.placeholder)), roleEl = root.querySelector('#staff-role') ?? root.querySelector('select');
  const nameEl = root.querySelector('#staff-name'); if (nameEl) { nameEl.closest('div').parentElement.hidden = false; nameEl.value = ''; }
  if (phoneEl) { phoneEl.value = ''; phoneEl.placeholder = '+7 7XX XXX XX XX'; }
  const send = $$(root, 'button').find((b) => /^Отправить приглашение/.test(b.textContent.trim()));
  if (send) send.onclick = async (e) => {
    e.preventDefault(); if (!c.owner) return toast('Приглашать сотрудников может только владелец');
    const digits = (phoneEl?.value ?? '').replace(/\D/g, ''); if (digits.length < 10) return toast('Введите номер телефона');
    const { data, error } = await supabase.rpc('add_staff', { p_seller: c.seller.id, p_phone: digits, p_role: FROM(roleEl?.value ?? '') ?? 'manager' });
    if (error) return toast('Не удалось добавить сотрудника');
    toast(data === 'member' ? 'Сотрудник добавлен' : 'Приглашение сохранено: доступ откроется после входа по этому номеру'); reload();
  };
}
