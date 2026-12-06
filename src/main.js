import './style.css';
import screens from './screens.json';
import { bindScreen } from './bind.js';

const BASE = import.meta.env.BASE_URL;
const loaders = import.meta.glob('./screens/*.html', { query: '?raw', import: 'default' });
const app = document.getElementById('app');
const mq = window.matchMedia('(min-width: 900px)');

// Якоря из макетов → экраны
const ALIAS = {
  home: 'home', all: 'catalog', catalog: 'catalog', phones: 'catalog', smartphones: 'catalog', appliances: 'catalog',
  tv: 'catalog', computers: 'catalog', laptops: 'catalog', furniture: 'catalog', beauty: 'catalog', kids: 'catalog',
  pharmacy: 'catalog', auto: 'catalog', sport: 'catalog', hits: 'catalog',
  'cat-phones': 'catalog', 'cat-laptops': 'catalog', 'cat-tv': 'catalog', 'cat-home': 'catalog', 'cat-beauty': 'catalog', 'cat-sport': 'catalog',
  product: 'product', 'product-mac': 'product', 'product-dyson': 'product', 'product-coffee': 'product',
  p1: 'product', p2: 'product', p3: 'product', p4: 'product', p5: 'product', p6: 'product', p7: 'product', p8: 'product',
  cart: 'cart', favorites: 'favorites', orders: 'orders', cabinet: 'orders', profile: 'orders', 'order-detail': 'order-detail',
  addresses: 'addresses', postomat: 'addresses', cards: 'cards', payments: 'cards', notifications: 'notifications',
  chat: 'chat', returns: 'returns', reviews: 'reviews', 'all-reviews': 'reviews', photos: 'reviews', 'all-photos': 'reviews', review: 'review',
  compare: 'compare', gift: 'gift', gold: 'gift', bonus: 'bonus-history', installments: 'installments', travel: 'catalog',
  login: 'login', help: 'help', guide: 'help', 'topic-1': 'help', 'topic-2': 'help', 'topic-3': 'help',
  clients: 'home', business: 'seller-cabinet', partner: 'seller-cabinet', 'seller-cabinet': 'seller-cabinet',
  'add-product': 'add-product', storefront: 'storefront', sellers: 'storefront'
};

const current = () => (location.hash.replace(/^#\/?/, '') || 'home').split('?')[0];

async function render() {
  let slug = current();
  if (slug === 'screens') return renderIndex();
  if (!screens[slug]) slug = 'home';
  const dev = mq.matches && screens[slug].desktop ? 'desktop' : screens[slug].mobile ? 'mobile' : 'desktop';
  const load = loaders[`./screens/${slug}.${dev}.html`];
  const html = (await load()).replaceAll('%BASE%', BASE);
  app.innerHTML = html;
  document.title = `${screens[slug].title} — Свой магазин`;
  window.scrollTo(0, 0);
  bindScreen(slug, app);
}

function renderIndex() {
  app.innerHTML = `<div class="max-w-3xl mx-auto p-gutter-xl"><h1 class="font-display text-headline-lg mb-gutter-lg">Все экраны (${Object.keys(screens).length})</h1><ul class="grid sm:grid-cols-2 gap-gutter-sm">${
    Object.entries(screens).map(([k, v]) => `<li><a class="block bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md hover:border-secondary" href="#/${k}"><b>${v.title}</b><div class="text-body-sm text-on-surface-variant font-mono">#/${k}</div></a></li>`).join('')
  }</ul></div>`;
}

// Перехват якорных ссылок макетов
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const key = a.getAttribute('href').slice(1).replace(/^\//, '');
  if (key === 'back') { e.preventDefault(); history.back(); return; }
  if (screens[key.split('?')[0]] || key === 'screens') { e.preventDefault(); location.hash = `#/${key}`; return; }
  e.preventDefault();
  location.hash = `#/${ALIAS[key] || 'home'}`;
});

window.addEventListener('hashchange', render);
mq.addEventListener('change', render);
render();
