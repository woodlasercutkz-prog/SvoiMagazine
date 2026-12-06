import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Без ключей приложение работает в «демо-режиме» (макеты без БД)
export const supabase = url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null;

export const getUser = async () => (supabase ? (await supabase.auth.getUser()).data.user : null);

export async function findProduct(name) {
  const { data } = await supabase.from('products').select('id,name').ilike('name', `%${name.slice(0, 24)}%`).limit(1);
  return data?.[0] ?? null;
}

export async function addToCart(productId, offerId = null) {
  const { error } = await supabase.rpc('cart_add', { p_product: productId, p_offer: offerId });
  return !error;
}

export async function toggleFavorite(productId) {
  const { data, error } = await supabase.rpc('favorite_toggle', { p_product: productId });
  return error ? null : data; // true = добавлено, false = убрано
}

export async function counts() {
  const [c, f, o] = await Promise.all([
    supabase.from('cart_items').select('qty'),
    supabase.from('favorites').select('product_id', { count: 'exact', head: true }),
    supabase.from('orders').select('id', { count: 'exact', head: true })
  ]);
  return { cart: (c.data ?? []).reduce((s, r) => s + r.qty, 0), fav: f.count ?? 0, orders: o.count ?? 0 };
}

export const createOrder = (address, payment) => supabase.rpc('create_order_from_cart', { p_address: address ?? null, p_payment: payment ?? 'card' });
