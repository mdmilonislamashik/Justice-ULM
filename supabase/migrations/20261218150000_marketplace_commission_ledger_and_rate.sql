create table if not exists private.marketplace_commission_settings (
  setting_key text primary key default 'default' check (setting_key='default'),
  commission_rate numeric(5,2) not null default 5.00 check (commission_rate between 0 and 30),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
insert into private.marketplace_commission_settings(setting_key,commission_rate)
values('default',5.00) on conflict(setting_key) do nothing;

create table if not exists private.marketplace_commission_ledger (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.marketplace_orders(id) on delete restrict,
  buyer_id uuid not null references auth.users(id),
  seller_id uuid not null references auth.users(id),
  order_total numeric(14,2) not null check(order_total>0),
  commission_rate numeric(5,2) not null check(commission_rate between 0 and 30),
  commission_amount numeric(14,2) not null check(commission_amount>=0),
  currency text not null default 'BDT' check(currency='BDT'),
  collection_status text not null default 'due' check(collection_status in ('due','collected','waived','reversed')),
  created_at timestamptz not null default now(),
  collected_at timestamptz,
  note text
);
create index if not exists marketplace_commission_status_created_idx
on private.marketplace_commission_ledger(collection_status,created_at desc);
revoke all on private.marketplace_commission_settings,private.marketplace_commission_ledger from public,anon,authenticated;
grant usage on schema private to service_role;
grant all on private.marketplace_commission_settings,private.marketplace_commission_ledger to service_role;

create or replace function private.record_marketplace_commission_on_delivery()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_rate numeric(5,2);
begin
 if new.status='delivered' and old.status is distinct from 'delivered' then
   select commission_rate into v_rate from private.marketplace_commission_settings where setting_key='default';
   v_rate:=coalesce(v_rate,5.00);
   insert into private.marketplace_commission_ledger(order_id,buyer_id,seller_id,order_total,commission_rate,commission_amount,note)
   values(new.id,new.buyer_id,new.seller_id,new.total,v_rate,round(new.total*v_rate/100,2),'Delivery marked complete; commission due, collection not yet confirmed')
   on conflict(order_id) do nothing;
 end if;
 if new.status='cancelled' and old.status='delivered' then
   update private.marketplace_commission_ledger set collection_status='reversed',note='Order cancelled after delivery status; review required'
   where order_id=new.id and collection_status='due';
 end if;
 return new;
end;
$$;
drop trigger if exists trg_marketplace_commission_on_delivery on public.marketplace_orders;
create trigger trg_marketplace_commission_on_delivery
after update of status on public.marketplace_orders
for each row execute function private.record_marketplace_commission_on_delivery();

create or replace function public.admin_set_marketplace_commission_rate(p_rate numeric)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_actor uuid:=auth.uid();
begin
 if v_actor is null or not exists(select 1 from private.ad_center_admins a where a.user_id=v_actor) then
   raise exception 'Admin permission required';
 end if;
 if p_rate<0 or p_rate>30 then raise exception 'Commission rate must be between 0 and 30'; end if;
 insert into private.marketplace_commission_settings(setting_key,commission_rate,updated_by,updated_at)
 values('default',p_rate,v_actor,now())
 on conflict(setting_key) do update set commission_rate=excluded.commission_rate,updated_by=v_actor,updated_at=now();
 return jsonb_build_object('success',true,'commission_rate',p_rate);
end;
$$;
revoke all on function public.admin_set_marketplace_commission_rate(numeric) from public,anon;
grant execute on function public.admin_set_marketplace_commission_rate(numeric) to authenticated;
