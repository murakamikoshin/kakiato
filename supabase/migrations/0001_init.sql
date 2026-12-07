-- カキアト：初期スキーマ
-- Supabase の SQL Editor で実行するか、supabase db push で適用する。

-- ───────────────────────── プロフィール
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text check (char_length(display_name) <= 40),
  use_case text check (use_case in ('novel','writer','essay','contest','exam','all')),
  plan text not null default 'free' check (plan in ('free','pro')),
  -- 打ち方の癖を記録して過去の自分と比べる（本人が有効にした場合のみ。Pro）
  habit_opt_in boolean not null default false,
  stripe_customer_id text unique,
  stripe_subscription_id text,
  plan_period_end timestamptz,
  created_at timestamptz not null default now()
);

-- 新規ユーザー（匿名を含む）にプロフィールを作る
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ───────────────────────── ドキュメント
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  -- 記録の種類。いまは文章のみ。イラスト（drawing）などを足すときはここを広げる
  kind text not null default 'text' check (kind in ('text')),
  title text not null default '' check (char_length(title) <= 120),
  content text not null default '',
  use_case text,
  status text not null default 'draft' check (status in ('draft','published','unpublished')),
  public_slug text unique,
  show_content boolean not null default true,
  last_seq int not null default -1,
  total_ms int, active_ms int, away_ms int,
  keystrokes int, ime_commits int, ime_reconverts int, delete_count int,
  paste_count int, paste_chars int, quote_chars int,
  char_count int,
  key_interval_cv real,
  flags jsonb not null default '[]',
  device text check (device in ('pc','mobile')),
  habit jsonb,          -- 打ち方の癖（集計値のみ）。有効にした人だけ保存
  habit_match jsonb,    -- 過去の自分との近さ {score,label,n,device}
  log_path text,
  log_sha256 text,
  published_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index documents_user_idx on public.documents (user_id, updated_at desc);
create index documents_published_idx on public.documents (user_id, published_at);

-- 公開後は本文・記録・指標を変えられない
create function public.lock_published() returns trigger language plpgsql as $$
begin
  if old.status <> 'draft' and (
     new.content is distinct from old.content or
     new.log_sha256 is distinct from old.log_sha256 or
     new.flags is distinct from old.flags or
     new.habit_match is distinct from old.habit_match or
     new.char_count is distinct from old.char_count or
     new.published_at is distinct from old.published_at or
     new.public_slug is distinct from old.public_slug) then
    raise exception 'published document is immutable';
  end if;
  if old.status <> 'draft' and new.status = 'draft' then
    raise exception 'cannot return to draft';
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger documents_lock before update on public.documents
for each row execute function public.lock_published();

-- ───────────────────────── 執筆中のログ（公開時に結合して削除）
create table public.log_chunks (
  document_id uuid not null references public.documents on delete cascade,
  seq int not null check (seq >= 0),
  events jsonb not null,
  client_t_end int not null,
  received_at timestamptz not null default now(),
  primary key (document_id, seq)
);

-- ───────────────────────── Stripe Webhook の二重処理防止
create table public.stripe_events (
  id text primary key,
  type text not null,
  processed_at timestamptz not null default now()
);

-- ───────────────────────── 準備中の用途への通知登録
create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) <= 254),
  use_case text not null,
  org_type text,
  created_at timestamptz not null default now(),
  unique (email, use_case)
);

-- ───────────────────────── RLS
alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.log_chunks enable row level security;
alter table public.stripe_events enable row level security;
alter table public.waitlist enable row level security;

create policy "本人のプロフィールを読む" on public.profiles for select using (auth.uid() = id);
create policy "本人のプロフィールを更新" on public.profiles for update using (auth.uid() = id);
-- plan と Stripe 関連は列の権限で守る（更新できるのは表示名と用途だけ）
revoke update on public.profiles from authenticated, anon;
grant update (display_name, use_case, habit_opt_in) on public.profiles to authenticated;

create policy "本人のドキュメントを読む" on public.documents for select using (auth.uid() = user_id);
create policy "ドキュメントを作る" on public.documents for insert with check (auth.uid() = user_id and status = 'draft');
create policy "下書きを更新" on public.documents for update using (auth.uid() = user_id and status = 'draft');
-- 公開・非公開・削除はサーバー（service role）だけが行う
revoke update on public.documents from authenticated, anon;
grant update (title, content) on public.documents to authenticated;

create policy "本人の記録を読む" on public.log_chunks for select
  using (exists (select 1 from public.documents d where d.id = document_id and d.user_id = auth.uid()));
-- 記録の書き込みは /api/chunks（service role）経由のみ

-- waitlist と stripe_events はクライアントから触れない（service role のみ）

-- ───────────────────────── 証明書の公開項目を返す（ログイン不要）
create function public.get_certificate(slug text)
returns table (
  title text, content text, show_content boolean, use_case text,
  display_name text,
  total_ms int, active_ms int, away_ms int,
  keystrokes int, ime_commits int, ime_reconverts int, delete_count int,
  paste_count int, paste_chars int, quote_chars int, char_count int,
  key_interval_cv real, flags jsonb, habit_match jsonb,
  log_path text, log_sha256 text, published_at timestamptz, plan text
)
language sql stable security definer set search_path = '' as $$
  select d.title,
         case when d.show_content then d.content else null end,
         d.show_content, d.use_case,
         p.display_name,
         d.total_ms, d.active_ms, d.away_ms,
         d.keystrokes, d.ime_commits, d.ime_reconverts, d.delete_count,
         d.paste_count, d.paste_chars, d.quote_chars, d.char_count,
         d.key_interval_cv, d.flags, d.habit_match,
         d.log_path, d.log_sha256, d.published_at, p.plan
  from public.documents d
  join public.profiles p on p.id = d.user_id
  where d.public_slug = slug and d.status = 'published' and d.deleted_at is null
$$;
revoke all on function public.get_certificate(text) from public;
grant execute on function public.get_certificate(text) to anon, authenticated;

-- ───────────────────────── ストレージ（公開ログ）
insert into storage.buckets (id, name, public) values ('logs', 'logs', true)
on conflict (id) do nothing;
-- 書き込みは service role のみ。読み取りは公開バケットのURLから。
