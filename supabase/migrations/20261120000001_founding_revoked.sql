-- Founding Creator spots can be taken back from junk posters, and the freed number
-- goes to the next real creator.
--
-- private.founding_revoked: people who lost their spot. They never get a number again,
-- even if they post later. To take a spot back:
--   insert into private.founding_revoked (profile_id, reason)
--     select id, 'why' from public.profiles where username = '…';
--   update public.profiles set founding_number = null where username = '…';

create table private.founding_revoked (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  reason text,
  revoked_at timestamptz not null default now()
);
alter table private.founding_revoked enable row level security;

-- Give the lowest free number (so a revoked spot is reused), and skip revoked people
create or replace function private.assign_founding_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  creator public.profiles;
  next_number smallint;
begin
  select * into creator from public.profiles where id = new.creator_id;
  if creator.id is null or creator.auth_user_id is null or creator.founding_number is not null
     or private.is_team_profile(creator)
     or exists (select 1 from private.founding_revoked r where r.profile_id = creator.id) then
    return new;
  end if;
  -- One at a time, so two first posts at once can't take the same number
  perform pg_advisory_xact_lock(hashtext('founding_number'));
  select min(n) into next_number
  from generate_series(1, 50) as n
  where not exists (select 1 from public.profiles p where p.founding_number = n);
  if next_number is not null then
    update public.profiles set founding_number = next_number where id = creator.id;
  end if;
  return new;
end
$$;
revoke execute on function private.assign_founding_number() from public, anon, authenticated;
