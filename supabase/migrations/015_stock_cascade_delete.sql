-- Add ON DELETE CASCADE to stock_products FK references
-- so deleting a product automatically removes its movements, orders, and alerts

alter table public.stock_movements
  drop constraint stock_movements_product_id_fkey,
  add constraint stock_movements_product_id_fkey
    foreign key (product_id) references public.stock_products(id) on delete cascade;

alter table public.stock_orders
  drop constraint stock_orders_product_id_fkey,
  add constraint stock_orders_product_id_fkey
    foreign key (product_id) references public.stock_products(id) on delete cascade;

alter table public.stock_alerts
  drop constraint stock_alerts_product_id_fkey,
  add constraint stock_alerts_product_id_fkey
    foreign key (product_id) references public.stock_products(id) on delete cascade;
