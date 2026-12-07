-- ───────────────────────── 立ち会いモード（企業・学校の有料プラン）
-- 試験・選考・コンテストで、画面・顔・手元の録画つきで書いてもらう。
-- 録画と監視の記録は主催者だけが見られる。クライアントからは直接触れない（サーバーが service role で扱う）。

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  owner_id uuid not null references auth.users (id) on delete cascade,
  -- trial: 試験運用（受験10人まで） / standard: 有料
  plan text not null default 'trial' check (plan in ('trial', 'standard')),
  created_at timestamptz not null default now()
);

create table public.org_members (
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'reviewer' check (role in ('owner', 'reviewer')),
  primary key (org_id, user_id)
);

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  -- お題。受験者が録画を始めて「書き始める」を押すまで見せない
  prompt text not null check (char_length(prompt) between 1 and 4000),
  instructions text,
  time_limit_min int not null check (time_limit_min between 5 and 600),
  min_chars int,
  max_chars int,
  require_screen boolean not null default true,
  require_face boolean not null default true,
  require_hand boolean not null default true,
  -- 受験者に渡す参加コード
  code text not null unique,
  opens_at timestamptz,
  closes_at timestamptz,
  created_at timestamptz not null default now()
);
create index exams_org_idx on public.exams (org_id, created_at desc);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  candidate_name text not null check (char_length(candidate_name) between 1 and 60),
  candidate_ref text,
  document_id uuid references public.documents (id) on delete set null,
  status text not null default 'setup' check (status in ('setup', 'writing', 'submitted', 'expired')),
  consented_at timestamptz not null default now(),
  started_at timestamptz,
  deadline timestamptz,
  submitted_at timestamptz,
  -- スマホを手元カメラにつなぐための合言葉（URLに入れる）
  hand_token text not null unique,
  hand_seen_at timestamptz,
  -- 手の動きの大きさ（1秒ごと、スマホの時計の時刻つき）
  motion jsonb not null default '[]',
  -- 手の動きと打鍵の一致度（-1〜1）と、スマホと書く端末の時計のずれ（ミリ秒）
  sync_score real,
  sync_offset_ms int,
  created_at timestamptz not null default now(),
  unique (exam_id, user_id)
);
create index attempts_exam_idx on public.attempts (exam_id, created_at desc);

-- 監視中に起きたこと（画面共有が止まった、顔が映らない、全画面をやめた、など）
create table public.proctor_events (
  id bigint generated always as identity primary key,
  attempt_id uuid not null references public.attempts (id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null,
  detail jsonb
);
create index proctor_events_attempt_idx on public.proctor_events (attempt_id, at);

-- 録画の断片。MediaRecorder の断片を順番に保存し、つなげて再生する
create table public.media_chunks (
  attempt_id uuid not null references public.attempts (id) on delete cascade,
  stream text not null check (stream in ('screen', 'face', 'hand')),
  seq int not null check (seq >= 0),
  path text not null,
  bytes int not null,
  started_at timestamptz not null,
  received_at timestamptz not null default now(),
  primary key (attempt_id, stream, seq)
);

alter table public.documents add column if not exists attempt_id uuid references public.attempts (id) on delete set null;

alter table public.organizations enable row level security;
alter table public.org_members enable row level security;
alter table public.exams enable row level security;
alter table public.attempts enable row level security;
alter table public.proctor_events enable row level security;
alter table public.media_chunks enable row level security;
-- ポリシーは作らない＝クライアントからは読めない・書けない。すべてサーバー経由

insert into storage.buckets (id, name, public) values ('proctor', 'proctor', false)
on conflict (id) do nothing;

-- 証明書に「立ち会いあり」を出すための情報（録画そのものは返さない）
create or replace function public.get_proctoring(slug text)
returns table (org_name text, exam_title text, streams text[], sync_score real, submitted_at timestamptz, event_kinds text[])
language sql stable security definer set search_path = '' as $$
  select o.name, e.title,
         array(select distinct m.stream from public.media_chunks m where m.attempt_id = a.id order by 1),
         a.sync_score, a.submitted_at,
         array(select distinct pe.kind from public.proctor_events pe where pe.attempt_id = a.id order by 1)
  from public.documents d
  join public.attempts a on a.id = d.attempt_id
  join public.exams e on e.id = a.exam_id
  join public.organizations o on o.id = e.org_id
  where d.public_slug = slug and d.status = 'published' and d.deleted_at is null
$$;
revoke all on function public.get_proctoring(text) from public;
grant execute on function public.get_proctoring(text) to anon, authenticated;
