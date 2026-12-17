create table if not exists public.platform_expenses (
  id uuid primary key default gen_random_uuid(),
  vendor text not null check (char_length(vendor) between 1 and 120),
  category text not null check (category in ('hosting','database','storage','domain','api','security','marketing','software','other')),
  title text not null check (char_length(title) between 1 and 180),
  amount numeric(14,2) not null check (amount > 0),
  currency text not null default 'BDT' check (currency in ('BDT','USD')),
  due_date date,
  billing_url text,
  recurring text not null default 'one_time' check (recurring in ('one_time','monthly','yearly')),
  status text not null default 'due' check (status in ('due','paid','overdue','cancelled')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.platform_payment_methods (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('bkash','nagad','rocket','bank_transfer','visa_mastercard','paypal','other')),
  label text not null check (char_length(label) between 1 and 100),
  account_holder text,
  account_hint text,
  instructions text,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.platform_expense_payments (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.platform_expenses(id) on delete restrict,
  payment_method_id uuid references public.platform_payment_methods(id) on delete set null,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null default 'BDT' check (currency in ('BDT','USD')),
  transaction_reference text,
  payment_date timestamptz not null default now(),
  receipt_url text,
  notes text,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists platform_expenses_status_due_idx on public.platform_expenses(status,due_date);
create index if not exists platform_expense_payments_expense_idx on public.platform_expense_payments(expense_id,payment_date desc);
alter table public.platform_expenses enable row level security;
alter table public.platform_payment_methods enable row level security;
alter table public.platform_expense_payments enable row level security;
revoke all on public.platform_expenses, public.platform_payment_methods, public.platform_expense_payments from anon, public;
revoke all on public.platform_expenses, public.platform_payment_methods, public.platform_expense_payments from authenticated;
grant select, insert, update, delete on public.platform_expenses, public.platform_payment_methods, public.platform_expense_payments to authenticated;
drop policy if exists platform_expenses_admin_all on public.platform_expenses;
create policy platform_expenses_admin_all on public.platform_expenses for all to authenticated using (public.admin_control_is_admin((select auth.uid())) or public.is_ad_center_admin()) with check (public.admin_control_is_admin((select auth.uid())) or public.is_ad_center_admin());
drop policy if exists platform_payment_methods_admin_all on public.platform_payment_methods;
create policy platform_payment_methods_admin_all on public.platform_payment_methods for all to authenticated using (public.admin_control_is_admin((select auth.uid())) or public.is_ad_center_admin()) with check (public.admin_control_is_admin((select auth.uid())) or public.is_ad_center_admin());
drop policy if exists platform_expense_payments_admin_all on public.platform_expense_payments;
create policy platform_expense_payments_admin_all on public.platform_expense_payments for all to authenticated using (public.admin_control_is_admin((select auth.uid())) or public.is_ad_center_admin()) with check (public.admin_control_is_admin((select auth.uid())) or public.is_ad_center_admin());