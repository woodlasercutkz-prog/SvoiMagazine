-- Демо-данные (названия совпадают с карточками в макетах)
insert into categories(slug,name,sort) values ('phones','Телефоны и гаджеты',1),('appliances','Бытовая техника',2),('tv','ТВ, Аудио, Видео',3),('computers','Компьютеры',4),('beauty','Красота, здоровье',5);
insert into sellers(id,name,rating,description) values ('00000000-0000-0000-0000-000000000001','ТОО «ТехноДом Алматы»',4.9,'Электроника и бытовая техника');
insert into products(sku,name,brand,category_id,image,rating) values
 ('IP16P-256','Смартфон Apple iPhone 16 Pro 256Gb титан','Apple',1,'img/be871ad6.webp',4.9),
 ('QE65Q60D','Телевизор Samsung QE65Q60DAUXCE 4K QLED','Samsung',3,'img/8279ddc2.webp',4.8),
 ('DYS-HD07','Фен Dyson Supersonic HD07 никель / медь','Dyson',5,'img/cbe2a79e.webp',4.9);
insert into offers(product_id,seller_id,price,old_price,stock)
 select id,'00000000-0000-0000-0000-000000000001', case sku when 'IP16P-256' then 649990 when 'QE65Q60D' then 389990 else 219990 end, null, 25 from products;
insert into faq(topic,question,answer,sort) values ('Доставка','Как узнать статус заказа?','В разделе «Заказы» личного кабинета.',1),('Возврат','Как оформить возврат?','Откройте заказ и нажмите «Оформить возврат».',2);
