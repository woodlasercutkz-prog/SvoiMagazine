import { supabase } from './supabase.js';
import { fmt, leaves, $$, empty, toast, modal, esc, L } from './ui.js';
import { ctx } from './seller.js';
import { printHtml } from './seller3.js';

const MOBILE = () => !matchMedia('(min-width: 900px)').matches;
const one = (d) => (Array.isArray(d) ? d[0] : d);
const rub = (n) => `${fmt(n)} ₸`;
const plural = (n, f) => { const a = Math.abs(n) % 100, d = a % 10; return `${n} ${a > 10 && a < 20 ? f[2] : d === 1 ? f[0] : d >= 2 && d <= 4 ? f[1] : f[2]}`; };
const dmy = (d) => new Date(d).toLocaleDateString('ru-RU');
const iso = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
const MN = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const month = (off) => { const n = new Date(); const s = new Date(n.getFullYear(), n.getMonth() + off, 1), e = off === 0 ? n : new Date(n.getFullYear(), n.getMonth() + off + 1, 0); return { from: s, to: e, label: `${MN[s.getMonth()]} ${s.getFullYear()}` }; };
const quarter = () => { const n = new Date(), q = Math.floor(n.getMonth() / 3); return { from: new Date(n.getFullYear(), q * 3, 1), to: n, label: `${['I', 'II', 'III', 'IV'][q]} квартал ${n.getFullYear()}` }; };
const week = () => { const n = new Date(), s = new Date(n); s.setDate(n.getDate() - 6); return { from: s, to: n, label: '7 дней' }; };
const mask = (i) => (i ? `${i.slice(0, 4)} •••• ${i.slice(-4)}` : '—');
const short = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}K` : String(v));
const reload = () => window.dispatchEvent(new Event('hashchange'));
const PAY = { paid: 'Выплачено', pending: 'В обработке', rejected: 'Отклонено' };
const loadS = async (id) => { const [{ data: a }, { data: b }] = await Promise.all([supabase.from('sellers').select('name,legal_name').eq('id', id).limit(1), supabase.from('seller_private').select('bin,iban,bank_info').eq('seller_id', id).limit(1)]); return { ...one(a), ...one(b) }; };
const fin = async (id, p) => (await supabase.rpc('seller_finance', { p_seller: id, p_from: iso(p.from), p_to: iso(p.to) })).data;

function periodBar(btns, defs, pick) {
  if (btns.length < 2) return;
  const on = btns[0].className, off = btns[1].className;
  btns.forEach((b, i) => { if (defs[i]) { b.textContent = defs[i].label; b.className = i === 0 ? on : off; b.onclick = () => { btns.forEach((x, j) => (x.className = j === i ? on : off)); pick(defs[i]); }; } else b.remove(); });
}
function printAct(f, p, S, payouts) {
  printHtml('Акт сверки', `<h2>Акт сверки расчётов</h2><p>Период: ${esc(p.label)}<br>Продавец: ${esc(S?.legal_name || S?.name || '')}, БИН ${esc(S?.bin || '—')}</p>
  <table border="1" cellpadding="6" style="border-collapse:collapse;width:100%"><tr><td>Оборот по закрытым заказам</td><td>${rub(f.turnover)}</td></tr>
  <tr><td>Комиссия маркетплейса (${f.base_percent}%)</td><td>−${rub(f.base_fee)}</td></tr><tr><td>Комиссия по рассрочке (${f.inst_percent}%)</td><td>−${rub(f.inst_fee)}</td></tr>
  <tr><td>Логистика</td><td>−${rub(f.log_fee)}</td></tr><tr><td><b>К выплате продавцу</b></td><td><b>${rub(f.net)}</b></td></tr>
  <tr><td>Выплачено за всё время</td><td>${rub(f.paid)}</td></tr><tr><td>Заявки в обработке</td><td>${rub(f.pending)}</td></tr><tr><td>Доступно к выводу</td><td>${rub(f.available)}</td></tr></table>
  <p>Выплаты: ${payouts.length ? payouts.map((x) => `${dmy(x.created_at)} — ${rub(x.amount)} (${PAY[x.status]})`).join('; ') : 'нет'}</p><p>Документ сформирован автоматически ${new Date().toLocaleString('ru-RU')}. Электронной подписью не заверен.</p>`);
}

// ---------- Аналитика и выплаты ----------
export async function hydrateSellerAnalytics(root) {
  const c = await ctx(root, 'analytics'); if (!c) return;
  const mob = MOBILE();
  const [{ data: sd }, { data: pays }] = await Promise.all([loadS(c.seller.id).then((d) => ({ data: d })), supabase.from('payouts').select('*').eq('seller_id', c.seller.id).order('created_at', { ascending: false })]);
  const S = sd, pl = pays ?? [], wk = await fin(c.seller.id, week());
  const secs = $$(root, 'main section'), [s0, s1, s2, s3] = secs;
  const draw = async (p) => {
    const f = await fin(c.seller.id, p); if (!f) return;
    const k0 = leaves(s0).filter((x) => x.textContent.trim() && x.tagName !== 'BUTTON'); k0[1].textContent = rub(f.available);
    k0[2].textContent = S?.iban ? `Счёт ${mob ? '' : (S.legal_name ?? '') + ' '}${mask(S.iban)} • Комиссия ${mob ? '' : 'площадки '}${f.base_percent}% учтена` : 'Укажите IBAN в настройках магазина';
    const wd = s0.querySelector('button'); wd.textContent = `Вывести ${rub(f.available)}`; wd.disabled = !(f.available > 0 && S?.iban); wd.classList.toggle('opacity-50', wd.disabled);
    wd.onclick = async (e) => { e.preventDefault(); const { data, error } = await supabase.rpc('request_payout', { p_seller: c.seller.id }); error ? toast(/pending/.test(error.message) ? 'Уже есть заявка в обработке' : 'Не удалось создать заявку') : (toast(`Заявка на вывод ${rub(data)} создана`), reload()); };
    const k = leaves(s1).filter((x) => x.textContent.trim()), g = f.prev_turnover > 0 ? Math.round((f.turnover - f.prev_turnover) * 1000 / f.prev_turnover) / 10 : null;
    const grow = g === null ? 'Нет данных за прошлый период' : `${g >= 0 ? '+' : ''}${g}% к прошлому периоду`;
    k[0].textContent = mob ? `За ${p.label.split(' ')[0].toLowerCase()}` : `ВЫРУЧКА: ${p.label.toUpperCase()}`; k[1].textContent = mob ? `${short(f.turnover)} ₸` : rub(f.turnover); k[2].textContent = mob ? (g === null ? '—' : `${g >= 0 ? '+' : ''}${g}%`) : grow;
    k[4].textContent = rub(f.avg_check); k[5].textContent = mob ? plural(f.orders, ['заказ', 'заказа', 'заказов']) : plural(f.orders, ['закрытый заказ', 'закрытых заказа', 'закрытых заказов']);
    if (k[6]) { k[7].textContent = `${f.inst_share}%`; k[8].textContent = f.redemption === null ? 'Выкуп: нет данных' : `Успешный выкуп: ${f.redemption}%`; }
  };
  const days = wk?.daily ?? [], max = Math.max(1, ...days.map((d) => d.v)), WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const tot = leaves(s2).find((x) => /^Всего за неделю|₸$/.test(x.textContent.trim()) && x.tagName === 'SPAN'); if (tot) tot.textContent = mob ? `${short(wk?.turnover ?? 0)} ₸` : `Всего за неделю: ${rub(wk?.turnover ?? 0)}`;
  [...s2.children[1].children].forEach((col, i) => { const d = days[i]; if (!d) return col.remove(); const bar = col.querySelector('div'), sp = col.querySelectorAll('span');
    bar.style.height = `${Math.max(3, Math.round(d.v * 100 / max))}%`; bar.title = rub(d.v); if (sp.length > 1) sp[0].textContent = d.v ? short(d.v) : '0'; sp[sp.length - 1].textContent = WD[new Date(d.d).getDay()]; });
  const rows = mob ? s3.children[1] : s3.querySelector('tbody');
  if (mob) { const t = rows.children[0]; rows.replaceChildren(...(pl.length ? pl.map((x) => { const r = t.cloneNode(true), l = L(r); l[0].textContent = dmy(x.created_at); l[1].textContent = mask(S?.iban); l[2].textContent = rub(x.amount); l[3].textContent = PAY[x.status]; return r; }) : [empty('Выплат пока не было')])); }
  else { const t = rows.rows[0]; rows.replaceChildren(...(pl.length ? pl.map((x) => { const r = t.cloneNode(true), cs = r.cells; const set = (cell, v) => { const l = leaves(cell); (l[0] ?? cell).textContent = v; }; set(cs[0], dmy(x.created_at)); set(cs[1], `Заявка на вывод ${x.period ?? ''}`); set(cs[2], mask(S?.iban)); set(cs[3], rub(x.amount)); set(cs[4], PAY[x.status]); return r; }) : [(() => { const r = document.createElement('tr'); r.innerHTML = '<td colspan="5" class="text-center py-gutter-xl text-on-surface-variant">Выплат пока не было</td>'; return r; })()])); }
  const act = $$(root, 'button').find((b) => /Скачать акт сверки/.test(b.textContent));
  let cur = month(0); if (act) act.onclick = async () => { const f = await fin(c.seller.id, cur); printAct(f, cur, S, pl); };
  const bar = $$(root, 'main > div button').filter((b) => /дней|20\d\d|Квартал/.test(b.textContent));
  periodBar(bar, [week(), month(0), quarter()], (p) => { cur = p; draw(p); });
  await draw(bar.length ? week() : month(0)); if (bar.length) cur = week();
}

// ---------- Финансовая отчётность ----------
export async function hydrateSellerFinance(root) {
  const c = await ctx(root, 'finance'); if (!c) return;
  const mob = MOBILE();
  const [{ data: sd }, { data: pays }] = await Promise.all([loadS(c.seller.id).then((d) => ({ data: d })), supabase.from('payouts').select('*').eq('seller_id', c.seller.id).order('created_at', { ascending: false })]);
  const S = sd, pl = pays ?? [], secs = $$(root, 'main section');
  let cur = month(0), last = null;
  const draw = async (p) => {
    cur = p; const f = await fin(c.seller.id, p); if (!f) return; last = f;
    const rate = f.turnover ? ((f.base_fee + f.inst_fee + f.log_fee) * 100 / f.turnover).toFixed(1) : '0.0', fees = f.base_fee + f.inst_fee + f.log_fee;
    if (mob) {
      const k = leaves(secs[0]).filter((x) => x.textContent.trim()); k[0].textContent = `К ВЫПЛАТЕ: ${p.label.toUpperCase()}`; k[1].textContent = rub(f.net); k[2].textContent = `${rate}%`;
      const rows = [...secs[1].children].slice(1); secs[1].querySelector('h2').textContent = `Комиссии: ${p.label}`;
      [[`Маркетплейс (${f.base_percent}%)`, f.base_fee], [`Рассрочка (${f.inst_percent}%)`, f.inst_fee], ['Логистика', f.log_fee]].forEach(([t, v], i) => { const l = L(rows[i]); l[0].textContent = t; l[1].textContent = `−${rub(v)}`; });
    } else {
      const k = leaves(secs[0]).filter((x) => x.textContent.trim());
      k[0].textContent = `ОБОРОТ: ${p.label.toUpperCase()}`; k[1].textContent = rub(f.turnover); k[2].textContent = plural(f.orders, ['закрытый заказ', 'закрытых заказа', 'закрытых заказов']);
      k[4].textContent = rub(fees); k[5].textContent = `Средняя ставка: ${rate}%`;
      k[6].textContent = 'ВЫПЛАЧЕНО НА Р/С (ВСЕГО)'; k[7].textContent = rub(f.paid); k[8].textContent = `ИИК ${mask(S?.iban)}${S?.bank_info ? ` • ${S.bank_info}` : ''}`;
      const det = secs.find((s) => /Детализация комиссий/.test(s.textContent)), rows = [...det.querySelector('h2').nextElementSibling.children];
      [[`Базовая комиссия маркетплейса (${f.base_percent}%)`, `−${rub(f.base_fee)}`], [`Комиссия по рассрочке (${f.inst_percent}% от оборота в рассрочку)`, `−${rub(f.inst_fee)}`], ['Логистика и доставка в постаматы', `−${rub(f.log_fee)}`], ['Итого к выплате продавцу', rub(f.net)]].forEach(([t, v], i) => { const l = L(rows[i]); if (l[0]) { l[0].textContent = t; l[1].textContent = v; } });
    }
  };
  if (!mob) {
    const reg = secs.find((s) => /Реестр платёжных поручений/.test(s.textContent)), box = reg.querySelector('h2').nextElementSibling, t = box.children[0];
    box.replaceChildren(...(pl.length ? pl.map((x) => { const r = t.cloneNode(true), l = L(r); l[0].textContent = `Заявка № ${x.id.slice(0, 4).toUpperCase()} • ${dmy(x.created_at)}`; l[1].textContent = `Выплата ${x.period ?? ''}`; l[2].textContent = rub(x.amount); l[3].textContent = PAY[x.status]; return r; }) : [empty('Платёжных поручений пока нет')]));
    const aside = root.querySelector('aside'), cards = [...aside.querySelector('h2').nextElementSibling.children];
    const doc = (re) => cards.find((x) => re.test(x.textContent));
    cards.forEach((x) => { if (/Счёт-фактура|Акт выполненных работ/.test(x.textContent)) x.remove(); });
    const ak = doc(/Акт сверки/); if (ak) { leaves(ak).filter((x) => x.textContent.trim() === 'ЭЦП').forEach((x) => x.remove()); const l = L(ak); l.find((x) => /^№ АС/.test(x.textContent.trim())).textContent = `Печатная форма • ${cur.label}`; ak.querySelector('button').textContent = 'Открыть акт для печати'; ak.querySelector('button').onclick = () => last && printAct(last, cur, S, pl); }
    const rg = doc(/Реестр заказов/); if (rg) { const b = rg.querySelector('button'); b.textContent = 'Выгрузить CSV'; leaves(rg).find((x) => /операц/.test(x.textContent)).textContent = 'Формат CSV'; b.onclick = async () => {
      const { data } = await supabase.from('order_items').select('order_id,name,qty,price,orders!inner(created_at,status,payment)').eq('seller_id', c.seller.id).gte('orders.created_at', iso(cur.from)).lte('orders.created_at', `${iso(cur.to)}T23:59:59`).order('order_id');
      if (!data?.length) return toast('За период нет операций');
      const csv = '\uFEFF' + ['Дата;Заказ;Товар;Кол-во;Сумма;Статус;Оплата', ...data.map((r) => [dmy(r.orders.created_at), `SM-${r.order_id}`, `"${r.name.replace(/"/g, '""')}"`, r.qty, r.price * r.qty, r.orders.status, r.orders.payment].join(';'))].join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `orders-${iso(cur.from)}_${iso(cur.to)}.csv`; a.click(); URL.revokeObjectURL(a.href); }; }
  } else {
    const dsec = secs.find((s) => /Закрывающие документы/.test(s.textContent)); const cards = [...dsec.children].slice(1);
    cards.forEach((x) => { if (/ЭСФ/.test(x.textContent)) x.remove(); });
    const ak = cards.find((x) => /Акт сверки/.test(x.textContent)); if (ak) { const l = L(ak); l[0].textContent = 'Акт сверки'; l[1].textContent = 'Печатная форма'; ak.querySelector('button').textContent = 'Открыть акт для печати'; ak.querySelector('button').onclick = () => last && printAct(last, cur, S, pl); }
  }
  const bar = $$(root, 'main > div button').filter((b) => /20\d\d|квартал/i.test(b.textContent));
  periodBar(bar, [month(0), month(-1), quarter()], draw); await draw(month(0));
}

// ---------- Доставка и самовывоз ----------
const num = (v) => Number(String(v ?? '').replace(/\D/g, '')) || 0;
const money = (n) => (n ? rub(n) : '');
export async function hydrateSellerDelivery(root) {
  const c = await ctx(root, 'delivery'); if (!c) return;
  const S = one((await supabase.from('sellers').select('delivery_tariffs,pickup_points').eq('id', c.seller.id).limit(1)).data) ?? {};
  const T = { postomat: { on: false, base: 0, free: 0 }, courier: { on: false, base: 0, express: 0, free: 0 }, regions: { on: false, base: 0 }, ...(Array.isArray(S.delivery_tariffs) ? {} : S.delivery_tariffs) };
  let P = Array.isArray(S.pickup_points) ? S.pickup_points : [];
  const mob = MOBILE(), save = async () => { const { error } = await supabase.rpc('save_delivery', { p_seller: c.seller.id, p_tariffs: T, p_points: P }); error ? toast('Не удалось сохранить') : toast('Сохранено'); return !error; };
  const kpis = () => { const k = leaves($$(root, 'main section')[0]).filter((x) => x.textContent.trim()); const n = Object.values(T).filter((x) => x.on).length;
    if (mob) { k[1].textContent = plural(n, ['активный', 'активных', 'активных']); k[2].textContent = plural(P.filter((p) => p.active !== false).length, ['точка', 'точки', 'точек']); k[3].textContent = T.courier.free ? `Бесплатно от ${rub(T.courier.free)}` : 'Бесплатная доставка не задана'; }
    else { k[1].textContent = plural(n, ['активный', 'активных', 'активных']); k[4].textContent = T.courier.free ? rub(T.courier.free) : '—'; k[7].textContent = plural(P.filter((p) => p.active !== false).length, ['точка', 'точки', 'точек']); k[8]?.remove(); } };
  const F = (id) => root.querySelector('#' + id);
  if (!mob) {
    const map = { 'post-tariff': ['postomat', 'base'], 'post-free': ['postomat', 'free'], 'courier-base': ['courier', 'base'], 'courier-express': ['courier', 'express'], 'courier-free': ['courier', 'free'] };
    const ex = { 'post-tariff': '790 ₸', 'post-free': '15 000 ₸', 'courier-base': '1 500 ₸', 'courier-express': '2 500 ₸', 'courier-free': '50 000 ₸' };
    for (const [id, [g, k]] of Object.entries(map)) { const el = F(id); el.value = money(T[g][k]); el.placeholder = `Например: ${ex[id]}`; }
    const arts = $$(root, 'main article'), keys = ['postomat', 'courier', 'regions'];
    arts.forEach((a, i) => { const ck = a.querySelector('input[type=checkbox]'); ck.checked = !!T[keys[i]]?.on; });
    const save1 = $$(root, 'button').find((b) => /^Сохранить тарифы/.test(b.textContent.trim()));
    save1.onclick = async (e) => { e.preventDefault(); for (const [id, [g, k]] of Object.entries(map)) T[g][k] = num(F(id).value); arts.forEach((a, i) => (T[keys[i]].on = a.querySelector('input[type=checkbox]').checked)); if (await save()) kpis(); };
    const aside = root.querySelector('aside'), list = aside.querySelector('h2').nextElementSibling, tpl = list.children[0];
    const draw = () => { list.replaceChildren(...(P.length ? P.map((p, i) => { const el = tpl.cloneNode(true), l = L(el);
      l[0].textContent = p.name; l[1].textContent = p.active === false ? 'Отключён' : 'Активен'; l[2].textContent = p.address; l[3].textContent = p.hours || 'График не указан';
      l[1].style.cursor = 'pointer'; l[1].onclick = async () => { p.active = p.active === false; await save(); draw(); kpis(); };
      const del = document.createElement('button'); del.type = 'button'; del.className = 'text-error font-label text-label-md self-start'; del.textContent = 'Удалить'; del.onclick = async () => { P = P.filter((_, j) => j !== i); await save(); draw(); kpis(); }; el.appendChild(del); return el; }) : [empty('Пунктов самовывоза пока нет')])); };
    draw();
    const inputs = $$(aside, 'input'), addr = inputs.find((x) => /Адрес/.test(x.placeholder)), hrs = inputs.find((x) => x !== addr);
    hrs.value = ''; hrs.placeholder = 'Например: Пн–Вс 10:00–20:00';
    $$(aside, 'button').find((b) => /^Добавить точку/.test(b.textContent.trim())).onclick = async (e) => { e.preventDefault(); const a = addr.value.trim(); if (a.length < 5) return toast('Введите адрес'); P = [...P, { name: a.split(',')[0].trim(), address: a, hours: hrs.value.trim(), active: true }]; if (await save()) { addr.value = ''; hrs.value = ''; draw(); kpis(); } };
  } else {
    const sec = $$(root, 'main section').find((s) => /Тарифы доставки/.test(s.textContent)), rows = [...sec.children].slice(1), keys = ['postomat', 'courier', 'regions'];
    const txt = (k) => (T[k].on || T[k].base ? `${T[k].base ? rub(T[k].base) : 'Тариф не задан'}${T[k].free ? ` • Бесплатно от ${rub(T[k].free)}` : ''}` : 'Тариф не задан');
    rows.forEach((r, i) => { const l = L(r), ck = r.querySelector('input[type=checkbox]'); ck.checked = !!T[keys[i]].on; l[1].textContent = txt(keys[i]); ck.onchange = () => { T[keys[i]].on = ck.checked; kpis(); };
      r.firstElementChild.onclick = async () => { const f = [{ name: 'base', label: 'Базовый тариф, ₸', value: T[keys[i]].base || '', mode: 'numeric' }]; if (keys[i] !== 'regions') f.push({ name: 'free', label: 'Бесплатно от суммы, ₸', value: T[keys[i]].free || '', mode: 'numeric' });
        const v = await modal('Тариф доставки', f); if (!v) return; T[keys[i]].base = num(v.base); if ('free' in v) T[keys[i]].free = num(v.free); l[1].textContent = txt(keys[i]); kpis(); }; });
    const psec = $$(root, 'main section').find((s) => /Пункты самовывоза/.test(s.textContent)), btn = psec.querySelector('button'), old = [...psec.children].filter((x) => x.tagName === 'DIV');
    const drawP = () => { [...psec.querySelectorAll('[data-pt]')].forEach((x) => x.remove()); (P.length ? P : [null]).forEach((p, i) => { const d = old[0].cloneNode(true); d.dataset.pt = 1; const l = L(d); if (!p) { l[0].textContent = 'Пунктов самовывоза пока нет'; l[1].textContent = 'Нажмите «Добавить пункт»'; } else { l[0].textContent = p.address; l[1].textContent = p.hours || 'График не указан'; d.onclick = async () => { if (confirm('Удалить пункт самовывоза?')) { P = P.filter((_, j) => j !== i); drawP(); kpis(); } }; } btn.before(d); }); };
    old.forEach((x) => x.remove()); old[0].remove; drawP();
    const add = btn.cloneNode(true); add.textContent = 'Добавить пункт'; add.onclick = async (e) => { e.preventDefault(); const v = await modal('Пункт самовывоза', [{ name: 'address', label: 'Адрес', required: true }, { name: 'hours', label: 'График (Пн–Вс 10:00–20:00)' }]); if (!v) return; P = [...P, { name: v.address.split(',')[0], address: v.address, hours: v.hours, active: true }]; drawP(); kpis(); }; btn.before(add);
    btn.onclick = async (e) => { e.preventDefault(); await save(); };
  }
  kpis();
}

// ---------- API и вебхуки ----------
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const EVENTS = ['order.created', 'order.paid', 'return.requested', 'auth.2fa_requested'];
export async function hydrateSellerApi(root) {
  const c = await ctx(root, 'api'); if (!c) return;
  const mob = MOBILE();
  const [{ data: ks }, { data: wh }] = await Promise.all([supabase.from('api_keys').select('label,last4').eq('seller_id', c.seller.id), supabase.from('webhooks').select('*').eq('seller_id', c.seller.id).limit(1)]);
  const keys = Object.fromEntries((ks ?? []).map((k) => [k.label, k]));
  const k = leaves($$(root, 'main section')[0]).filter((x) => x.textContent.trim());
  if (mob) { k[1].textContent = 'Не запущен'; k[2].textContent = '0 запросов'; k[3].textContent = '2FA не запущен'; }
  else { k[1].textContent = 'Не запущен'; k[2].textContent = 'Ключи и вебхуки сохраняются, сервер API подключается отдельно'; k[4].textContent = '—'; k[5].textContent = 'Журнал появится после запуска API'; k[7].textContent = 'Не запущен'; k[8].textContent = 'Генерация кодов доступна на экране «Кабинет»'; }
  const badge = leaves(root).find((x) => /^Подключён к WhatsApp$|^Активен$/.test(x.textContent.trim()) && x.closest('section')?.textContent.includes('/v1/auth/2fa/generate')); if (badge) badge.textContent = 'Не запущен';
  $$(root, 'button').filter((b) => /Тест 2FA-запроса|Проверить доставку/.test(b.textContent)).forEach((b) => (b.onclick = () => toast('API-сервер ещё не запущен: проверка станет доступна вместе с ним')));
  const gen = async (label) => {
    const key = `${label === 'production' ? 'sm_live_' : 'sm_test_'}${hex(24)}`;
    await supabase.from('api_keys').delete().match({ seller_id: c.seller.id, label });
    const { error } = await supabase.from('api_keys').insert({ seller_id: c.seller.id, label, key_hash: await sha(key), last4: key.slice(-4) });
    if (error) return toast('Не удалось выпустить ключ');
    try { await navigator.clipboard.writeText(key); } catch { /* буфер недоступен */ }
    await modal('Новый ключ', [{ name: 'k', label: 'Скопируйте его сейчас: повторно ключ не показывается', value: key, max: 80 }], 'Готово'); reload(); };
  for (const [lab, re, pre] of [['production', /^PRODUCTION KEY$/, 'sm_live_'], ['sandbox', /^SANDBOX KEY$/, 'sm_test_']]) {
    const t = leaves(root).find((x) => re.test(x.textContent.trim())); if (!t) continue;
    const card = mob ? t.parentElement : t.parentElement, val = t.nextElementSibling, btns = $$(card, 'button');
    val.textContent = keys[lab] ? `${pre}••••••••${keys[lab].last4}` : 'Ключ не создан';
    const [copy, second] = btns, actBtn = second ?? copy; if (second) copy.remove();
    actBtn.textContent = keys[lab] ? 'Выпустить новый' : 'Создать'; actBtn.onclick = () => gen(lab);
  }
  leaves(root).filter((x) => /^WEBHOOK SECRET$/.test(x.textContent.trim())).forEach((x) => x.parentElement.remove());
  const log = $$(root, 'section').find((s) => /Журнал запросов/.test(s.textContent)); if (log) log.children[1].replaceChildren(empty('Запросов пока нет'));
  const url = root.querySelector('#webhook-url');
  if (url) {
    const W = one(wh); let ev = new Set(W?.events ?? []); url.value = W?.url ?? ''; url.placeholder = 'https://example.kz/webhooks/svoymagazin';
    const chips = $$(root, 'span').filter((s) => EVENTS.includes(s.textContent.trim()));
    const paint = () => chips.forEach((s) => s.classList.toggle('opacity-40', !ev.has(s.textContent.trim())));
    const persist = async () => { const u = url.value.trim(); if (!/^https:\/\/.+\..+/.test(u)) return toast('Адрес вебхука должен начинаться с https://');
      const { error } = await supabase.from('webhooks').upsert({ seller_id: c.seller.id, url: u, events: [...ev] }, { onConflict: 'seller_id' }); error ? toast('Не удалось сохранить вебхук') : toast('Вебхук сохранён'); };
    chips.forEach((s) => { s.style.cursor = 'pointer'; s.onclick = () => { const e = s.textContent.trim(); ev.has(e) ? ev.delete(e) : ev.add(e); paint(); if (url.value.trim()) persist(); }; }); paint();
    url.onchange = () => { if (url.value.trim()) persist(); };
  }
}
