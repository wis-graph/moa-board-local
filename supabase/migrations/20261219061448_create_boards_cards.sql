-- 모아보드: 보드와 카드
-- 규칙: 보드는 로그인한 사람이 만든다 · 링크를 가진 사람은 누구나 보고 카드를 붙인다(로그인 불필요) · 카드는 보드 주인만 지운다

create table public.boards (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users on delete cascade,
  title       text not null check (char_length(title) between 1 and 80),
  description text check (char_length(description) <= 300),
  created_at  timestamptz not null default now()
);
create index boards_owner_created_idx on public.boards (owner, created_at desc);

create table public.cards (
  id          uuid primary key default gen_random_uuid(),
  board_id    uuid not null references public.boards on delete cascade,
  author_name text not null check (char_length(author_name) between 1 and 40),
  content     text not null check (char_length(content) <= 500),
  color       text not null default 'butter'
              check (color in ('butter','peach','mint','sky','lilac','paper')),
  image_url   text check (char_length(image_url) <= 500),
  created_at  timestamptz not null default now()
);
create index cards_board_created_idx on public.cards (board_id, created_at desc);

alter table public.boards enable row level security;
alter table public.cards  enable row level security;

-- 보드: 누구나 읽기(링크로 열기), 로그인한 사람이 자기 보드 만들기, 주인만 고치기·지우기
create policy "boards read"   on public.boards for select to anon, authenticated using (true);
create policy "boards insert" on public.boards for insert to authenticated with check (owner = (select auth.uid()));
create policy "boards update" on public.boards for update to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "boards delete" on public.boards for delete to authenticated using (owner = (select auth.uid()));

-- 카드: 누구나 읽기, 누구나 붙이기(있는 보드에만), 보드 주인만 지우기
create policy "cards read"   on public.cards for select to anon, authenticated using (true);
create policy "cards insert" on public.cards for insert to anon, authenticated
  with check (exists (select 1 from public.boards b where b.id = board_id));
create policy "cards delete" on public.cards for delete to authenticated
  using (exists (select 1 from public.boards b where b.id = board_id and b.owner = (select auth.uid())));

-- 다른 사람이 붙인 카드가 새로고침 없이 뜨게
alter publication supabase_realtime add table public.cards;
