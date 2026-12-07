-- 打鍵の時間の流れの指紋。ほかの証明書の時間の流れを借りた偽の記録を見つけるために使う。
-- 中身は打鍵間隔の並びのハッシュだけで、本文や打ったキーは含まない。公開しない。
alter table public.documents add column if not exists timing_fp bigint[];
create index if not exists documents_timing_fp_idx on public.documents using gin (timing_fp);

-- 指紋が重なる公開済みの証明書を返す（サーバーからのみ呼ぶ）
create or replace function public.timing_candidates(fp bigint[], max_rows int default 50)
returns table (timing_fp bigint[])
language sql
security definer
set search_path = public
as $$
  select d.timing_fp
  from public.documents d
  where d.status = 'published' and d.timing_fp && fp
  limit max_rows
$$;
revoke all on function public.timing_candidates(bigint[], int) from public, anon, authenticated;
