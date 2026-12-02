# Свой магазин — PWA

Маркетплейс: 35 экранов (десктоп + мобильная версия), клиентская часть и кабинет продавца.
Стек: Vite + Tailwind (дизайн-система из макетов) + vite-plugin-pwa + Supabase.

## Запуск
```bash
npm install
cp .env.example .env      # впишите URL и anon key проекта Supabase
npm run dev
```
Без `.env` приложение работает в демо-режиме (макеты без БД).

## Supabase
1. В SQL Editor выполните `supabase/schema.sql`, затем `supabase/seed.sql`.
2. Authentication → Providers → **Phone**: включите и подключите SMS-провайдера (вход по телефону + 6-значный код).
3. Authentication → URL Configuration: добавьте адрес сайта на GitHub Pages.
4. В клиент попадает только `anon key`. `service_role` в репозиторий и во фронтенд не класть.

## Деплой на GitHub Pages
1. Залить проект в репозиторий, ветка `main`.
2. Settings → Pages → Source: **GitHub Actions**.
3. Settings → Secrets and variables → Actions: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
4. Push в `main` — workflow `.github/workflows/deploy.yml` соберёт и опубликует.

## Структура
- `src/screens/<экран>.desktop.html` / `.mobile.html` — разметка экранов из макетов
- `src/main.js` — hash-роутер (`#/home`), выбор версии по ширине ≥ 900px, список экранов: `#/screens`
- `src/bind.js`, `src/supabase.js` — привязка к БД (вход, корзина, избранное, оформление заказа)
- `supabase/schema.sql` — таблицы всех разделов, RLS, RPC
