-- Paid recipes through Bachs (bachs.io), 2026-12-14.
--
-- Money flow: a buyer pays on Bachs checkout (USD). It's a destination charge: the creator's
-- share lands in their Bachs sub-account, Ai Recipy keeps a 20% platform fee. Bachs tells us
-- by webhook; only the server (service role) records paid purchases and orders.

-- ─── Creator payout accounts (Bachs Connect sub-accounts) ─────────────────────
-- Written only by the server (service role): creators can't mark themselves ready.
create table public.payout_accounts (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  bachs_account_id text not null unique,
  -- A payout destination (bank / mobile money) is saved and approved on Bachs
  payouts_ready boolean not null default false,
  livemode boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.payout_accounts enable row level security;
grant select, insert, update, delete on table public.payout_accounts to anon, authenticated, service_role;

create policy "See your own payout account" on public.payout_accounts
  for select to authenticated using (profile_id = (select private.current_profile_id()));

-- ─── Orders (one per checkout attempt) ────────────────────────────────────────
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  amount_cents integer not null check (amount_cents > 0),
  platform_fee_cents integer not null check (platform_fee_cents >= 0),
  currency text not null default 'USD',
  bachs_checkout_id text unique,
  bachs_charge_id text,
  status text not null default 'open' check (status in ('open', 'paid', 'expired', 'failed')),
  livemode boolean not null default false,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index orders_user_id_idx on public.orders (user_id);
create index orders_listing_id_idx on public.orders (listing_id);
alter table public.orders enable row level security;
grant select, insert, update, delete on table public.orders to anon, authenticated, service_role;

create policy "See your own orders" on public.orders
  for select to authenticated using (user_id = (select auth.uid()));

-- ─── Purchases: people record only free unlocks themselves ────────────────────
create function private.listing_is_free(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.listings where id = target and archived_at is null and price_cents = 0
  )
$$;

drop policy "Record your purchase" on public.purchases;
create policy "Record your purchase" on public.purchases
  for insert to authenticated with check (
    user_id = (select auth.uid()) and private.listing_is_free(listing_id)
  );

-- ─── A price needs somewhere to send the money ────────────────────────────────
-- Creators can set a price only once their payout account is ready.
create function private.guard_listing_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.price_cents > 0
     and (tg_op = 'INSERT' or new.price_cents is distinct from old.price_cents)
     and not exists (
       select 1 from public.payout_accounts
       where profile_id = new.creator_id and payouts_ready
     ) then
    raise exception 'Set up payouts before selling a recipe' using errcode = 'P0001';
  end if;
  return new;
end
$$;
create trigger listings_guard_price
before insert or update of price_cents on public.listings
for each row execute function private.guard_listing_price();
