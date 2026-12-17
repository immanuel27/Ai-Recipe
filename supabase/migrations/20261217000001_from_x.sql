-- "From X" (experiment, 2026-12-17): AI videos and motion graphics whose creators shared the
-- prompt publicly on X, added by the team with credit and a link to the original post (like
-- prompt-motion.com). Kept apart from `listings` on purpose: never in the feed or Explore, never
-- sold, no Founding Creator numbers, no likes/purchases. Creators can ask for removal
-- (hidden_at); the page says "Videos and prompts belong to their creators".

create table public.x_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,80}$'),
  tweet_id text not null unique check (tweet_id ~ '^[0-9]{5,25}$'),
  tweet_url text not null check (tweet_url ~ '^https://x\.com/[A-Za-z0-9_]{1,15}/status/[0-9]+$'),
  author_handle text not null check (author_handle ~ '^[A-Za-z0-9_]{1,15}$'),
  author_name text not null,
  title text not null check (char_length(title) between 1 and 120),
  prompt text not null check (char_length(prompt) between 1 and 20000),
  -- Where the creator shared the prompt, so people can check it
  prompt_source text not null default 'post' check (prompt_source in ('post', 'replies', 'separate_post')),
  tools text[] not null default '{}',
  kind text not null default 'video' check (kind in ('video', 'motion')),
  video_url text not null,
  poster_url text not null,
  width int check (width > 0),
  height int check (height > 0),
  duration_ms int check (duration_ms > 0),
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  -- Removed at the creator's request (or by the team); never shown again
  hidden_at timestamptz
);

create index x_posts_live_idx on public.x_posts (created_at desc) where hidden_at is null;

alter table public.x_posts enable row level security;

create policy "Anyone can see From X posts"
  on public.x_posts for select
  using (hidden_at is null or (select private.is_admin()));

create policy "Admins manage From X posts"
  on public.x_posts for all
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

grant select, insert, update, delete on table public.x_posts to anon, authenticated, service_role;
