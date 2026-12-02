-- «Свой магазин»: схема БД (Supabase / Postgres). Выполнить целиком в SQL Editor.
create extension if not exists pgcrypto;

-- ===== Профили и роли =====
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text, phone text, city text default 'Алматы', lang text default 'ru',
  bonus_balance int not null default 0, is_seller boolean not null default false,
  created_at timestamptz default now()
);
create or replace function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id, full_name, phone) values (new.id, new.raw_user_meta_data->>'full_name', new.phone);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- ===== Каталог =====
create table categories (id serial primary key, slug text unique not null, name text not null, sort int default 0);
create table sellers (
  id uuid primary key default gen_random_uuid(), owner_id uuid references profiles(id),
  name text not null, bin text, iban text, rating numeric(2,1) default 5.0, description text,
  delivery_tariffs jsonb default '[]', pickup_points jsonb default '[]', created_at timestamptz default now()
);
create table products (
  id uuid primary key default gen_random_uuid(), category_id int references categories(id),
  sku text unique, name text not null, brand text, description text, image text,
  specs jsonb default '{}', rating numeric(2,1) default 0, reviews_count int default 0, created_at timestamptz default now()
);
create table offers (   -- предложения продавцов
  id uuid primary key default gen_random_uuid(), product_id uuid not null references products on delete cascade,
  seller_id uuid not null references sellers on delete cascade,
  price int not null, old_price int, stock int not null default 0,
  installment_months int[] default '{12,24}', bonus_percent int default 5, delivery_label text default 'Доставка завтра',
  active boolean default true
);
create index on offers(product_id);

-- ===== Клиент: корзина, избранное, сравнение, адреса, оплата =====
create table cart_items (
  user_id uuid not null references profiles on delete cascade, product_id uuid not null references products,
  offer_id uuid references offers, qty int not null default 1 check (qty > 0), primary key (user_id, product_id)
);
create table favorites (user_id uuid not null references profiles on delete cascade, product_id uuid not null references products, primary key (user_id, product_id));
create table compare_items (user_id uuid not null references profiles on delete cascade, product_id uuid not null references products, primary key (user_id, product_id));
create table addresses (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles on delete cascade,
  kind text default 'address' check (kind in ('address','postomat')), title text, city text, street text, apartment text, is_default boolean default false
);
create table payment_methods (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles on delete cascade,
  brand text, last4 text check (length(last4)=4), is_default boolean default false  -- полный номер карты НЕ хранится
);

-- ===== Заказы, возвраты, рассрочка =====
create table orders (
  id bigint generated always as identity primary key, user_id uuid not null references profiles,
  status text not null default 'new' check (status in ('new','paid','shipped','delivered','cancelled','returned')),
  total int not null, payment text default 'card', address_id uuid references addresses, created_at timestamptz default now()
);
create table order_items (
  id uuid primary key default gen_random_uuid(), order_id bigint not null references orders on delete cascade,
  product_id uuid references products, offer_id uuid references offers, seller_id uuid references sellers,
  name text not null, price int not null, qty int not null
);
create table installments (
  id uuid primary key default gen_random_uuid(), order_id bigint not null references orders on delete cascade,
  months int not null, monthly int not null, due_date date not null, paid boolean default false
);
create table returns (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles, order_item_id uuid references order_items,
  reason text, comment text, status text default 'requested' check (status in ('requested','approved','rejected','received','refunded','dispute')),
  qr_code text default encode(gen_random_bytes(8),'hex'), created_at timestamptz default now()
);

-- ===== Бонусы, подарочные карты, уведомления, отзывы, чат =====
create table bonus_transactions (id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles, amount int not null, reason text, order_id bigint references orders, created_at timestamptz default now());
create table gift_cards (id uuid primary key default gen_random_uuid(), code text unique default upper(encode(gen_random_bytes(6),'hex')), nominal int not null, owner_id uuid references profiles, used boolean default false, created_at timestamptz default now());
create table notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles, kind text default 'info', title text, body text, read boolean default false, created_at timestamptz default now());
create table reviews (
  id uuid primary key default gen_random_uuid(), product_id uuid not null references products, user_id uuid not null references profiles,
  rating int not null check (rating between 1 and 5), pros text, cons text, body text, photos text[] default '{}',
  status text default 'pending' check (status in ('pending','published','rejected')), seller_reply text, created_at timestamptz default now()
);
create table support_threads (id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles, subject text, status text default 'open', created_at timestamptz default now());
create table support_messages (id uuid primary key default gen_random_uuid(), thread_id uuid not null references support_threads on delete cascade, author_id uuid references profiles, from_agent boolean default false, body text not null, created_at timestamptz default now());
create table faq (id serial primary key, topic text, question text, answer text, sort int default 0);

-- ===== Кабинет продавца =====
create table seller_members (seller_id uuid references sellers on delete cascade, user_id uuid references profiles on delete cascade, role text default 'manager' check (role in ('owner','admin','manager','logistics','accountant')), primary key (seller_id, user_id));
create table promos (id uuid primary key default gen_random_uuid(), seller_id uuid not null references sellers, code text, discount_percent int, starts_at date, ends_at date, active boolean default true);
create table shipments (id uuid primary key default gen_random_uuid(), seller_id uuid not null references sellers, order_id bigint references orders, waybill text, carrier text, status text default 'created', created_at timestamptz default now());
create table payouts (id uuid primary key default gen_random_uuid(), seller_id uuid not null references sellers, amount int not null, period text, status text default 'pending', created_at timestamptz default now());
create table reconciliation_acts (id uuid primary key default gen_random_uuid(), seller_id uuid not null references sellers, period text, file_url text, signed boolean default false);
create table api_keys (id uuid primary key default gen_random_uuid(), seller_id uuid not null references sellers, label text, key_hash text not null, last4 text, created_at timestamptz default now());  -- хранится только хэш
create table webhooks (id uuid primary key default gen_random_uuid(), seller_id uuid not null references sellers, url text not null, events text[] default '{order.created}', active boolean default true);

-- ===== Хелпер: участие в магазине =====
create or replace function is_seller_member(sid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from sellers s where s.id = sid and s.owner_id = auth.uid())
      or exists(select 1 from seller_members m where m.seller_id = sid and m.user_id = auth.uid()) $$;

-- ===== RLS =====
do $$ declare t text; begin
  foreach t in array array['profiles','categories','sellers','products','offers','cart_items','favorites','compare_items','addresses','payment_methods','orders','order_items','installments','returns','bonus_transactions','gift_cards','notifications','reviews','support_threads','support_messages','faq','seller_members','promos','shipments','payouts','reconciliation_acts','api_keys','webhooks']
  loop execute format('alter table %I enable row level security', t); end loop; end $$;

-- публичное чтение витрины
create policy pub_cat on categories for select using (true);
create policy pub_sel on sellers for select using (true);
create policy pub_prod on products for select using (true);
create policy pub_off on offers for select using (active);
create policy pub_faq on faq for select using (true);
create policy pub_rev on reviews for select using (status = 'published' or user_id = auth.uid());
-- «только свои» строки
create policy own_prof on profiles for all using (id = auth.uid()) with check (id = auth.uid());
do $$ declare t text; begin
  foreach t in array array['cart_items','favorites','compare_items','addresses','payment_methods','notifications','bonus_transactions']
  loop execute format('create policy own_%1$s on %1$I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t); end loop; end $$;
create policy own_orders on orders for select using (user_id = auth.uid());
create policy own_items on order_items for select using (exists(select 1 from orders o where o.id = order_id and o.user_id = auth.uid()) or is_seller_member(seller_id));
create policy own_inst on installments for select using (exists(select 1 from orders o where o.id = order_id and o.user_id = auth.uid()));
create policy own_ret on returns for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_gift on gift_cards for select using (owner_id = auth.uid());
create policy own_rev_w on reviews for insert with check (user_id = auth.uid());
create policy own_thr on support_threads for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_msg on support_messages for all using (exists(select 1 from support_threads t where t.id = thread_id and t.user_id = auth.uid()))
  with check (exists(select 1 from support_threads t where t.id = thread_id and t.user_id = auth.uid()) and from_agent = false);
-- продавец: только свой магазин
create policy sel_own on sellers for update using (is_seller_member(id));
create policy sel_ins on sellers for insert with check (owner_id = auth.uid());
create policy sel_off on offers for all using (is_seller_member(seller_id)) with check (is_seller_member(seller_id));
create policy sel_mem on seller_members for select using (user_id = auth.uid() or is_seller_member(seller_id));
do $$ declare t text; begin
  foreach t in array array['promos','shipments','payouts','reconciliation_acts','api_keys','webhooks']
  loop execute format('create policy sel_%1$s on %1$I for all using (is_seller_member(seller_id)) with check (is_seller_member(seller_id))', t); end loop; end $$;

-- ===== RPC для клиента =====
create or replace function cart_add(p_product uuid, p_offer uuid default null) returns void language sql security invoker as $$
  insert into cart_items(user_id, product_id, offer_id) values (auth.uid(), p_product, p_offer)
  on conflict (user_id, product_id) do update set qty = cart_items.qty + 1 $$;

create or replace function favorite_toggle(p_product uuid) returns boolean language plpgsql security invoker as $$
begin
  if exists(select 1 from favorites where user_id = auth.uid() and product_id = p_product) then
    delete from favorites where user_id = auth.uid() and product_id = p_product; return false;
  end if;
  insert into favorites values (auth.uid(), p_product); return true;
end $$;

-- Цены берутся из offers на сервере, а не от клиента
create or replace function create_order_from_cart(p_address uuid default null, p_payment text default 'card') returns bigint
language plpgsql security definer set search_path = public as $$
declare v_order bigint; v_total int;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  create temp table _c on commit drop as
    select c.product_id, p.name, c.qty, o.id offer_id, o.seller_id, o.price
    from cart_items c join products p on p.id = c.product_id
    join lateral (select * from offers where product_id = c.product_id and active and stock >= c.qty
                  order by (id = c.offer_id) desc, price limit 1) o on true
    where c.user_id = auth.uid();
  select coalesce(sum(price*qty),0) into v_total from _c;
  if v_total = 0 then raise exception 'cart is empty'; end if;
  insert into orders(user_id,total,payment,address_id) values (auth.uid(), v_total, p_payment, p_address) returning id into v_order;
  insert into order_items(order_id,product_id,offer_id,seller_id,name,price,qty) select v_order,product_id,offer_id,seller_id,name,price,qty from _c;
  update offers o set stock = o.stock - c.qty from _c c where o.id = c.offer_id;
  insert into bonus_transactions(user_id,amount,reason,order_id) values (auth.uid(), v_total*5/100, 'Бонус 5% за заказ', v_order);
  update profiles set bonus_balance = bonus_balance + v_total*5/100 where id = auth.uid();
  delete from cart_items where user_id = auth.uid();
  return v_order;
end $$;
revoke all on function create_order_from_cart from public; grant execute on function create_order_from_cart to authenticated;
