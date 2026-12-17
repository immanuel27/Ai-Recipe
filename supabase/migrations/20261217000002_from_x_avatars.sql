-- From X: the creator's X profile picture (copied to our Storage next to the video), shown in
-- the home feed and on the post page.
alter table public.x_posts add column author_avatar_url text;
