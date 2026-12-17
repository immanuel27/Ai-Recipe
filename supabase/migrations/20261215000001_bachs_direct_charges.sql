-- Switch paid recipes to Bachs Connect DIRECT charges (2026-12-15, founder's call after talking to
-- Bachs): the creator is the seller. Their Bachs account takes the payment, Bachs's processing
-- fee comes out of their sale, and Ai Recipy takes a 20% platform fee. Creators verify their ID
-- with Bachs (BVN, NIN, selfie) right before their first paid recipe goes on sale.

-- payout_accounts now holds a creator's Bachs *seller* account and its verification state
alter table public.payout_accounts
  add column status text not null default 'none'
    check (status in ('none', 'pending', 'restricted', 'rejected', 'ready')),
  -- At least one way to take payments (bank transfer, Nigerian card, dollar card) is active
  add column charges_ready boolean not null default false,
  -- 'seller' = takes payments itself (direct charges); 'payouts_only' = the old destination setup
  add column account_kind text not null default 'seller' check (account_kind in ('seller', 'payouts_only'));

comment on column public.payout_accounts.payouts_ready is 'A payout bank/wallet is saved on Bachs';
comment on column public.payout_accounts.charges_ready is 'Bachs verified the creator: they can sell';

-- Only sandbox test rows exist from the destination-charge version; they can't take payments
delete from public.payout_accounts where livemode = false;

-- The order remembers whose Bachs account took the payment (refunds go through it)
alter table public.orders add column bachs_account_id text;

-- A price needs a verified seller account
create or replace function private.guard_listing_price()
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
       where profile_id = new.creator_id and charges_ready and account_kind = 'seller'
     ) then
    raise exception 'Verify with Bachs before selling a recipe' using errcode = 'P0001';
  end if;
  return new;
end
$$;
