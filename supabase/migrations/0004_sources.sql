-- 書き手が挙げた参考資料（URL・種類・確かめた結果）と、出典で確かめた引用の文字数
alter table public.documents add column if not exists sources jsonb;
alter table public.documents add column if not exists cited_chars int not null default 0;

create or replace function public.lock_published() returns trigger language plpgsql as $$
begin
  if old.status <> 'draft' and (
     new.content is distinct from old.content or
     new.log_sha256 is distinct from old.log_sha256 or
     new.flags is distinct from old.flags or
     new.habit_match is distinct from old.habit_match or
     new.writer_note is distinct from old.writer_note or
     new.sources is distinct from old.sources or
     new.cited_chars is distinct from old.cited_chars or
     new.timing_fp is distinct from old.timing_fp or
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

-- 返す列が増えるので作り直す
drop function if exists public.get_certificate(text);
create function public.get_certificate(slug text)
returns table (
  title text, content text, show_content boolean, use_case text,
  display_name text,
  total_ms int, active_ms int, away_ms int,
  keystrokes int, ime_commits int, ime_reconverts int, delete_count int,
  paste_count int, paste_chars int, quote_chars int, char_count int,
  key_interval_cv real, flags jsonb, habit_match jsonb, writer_note text, sources jsonb,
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
         d.key_interval_cv, d.flags, d.habit_match, d.writer_note, d.sources,
         d.log_path, d.log_sha256, d.published_at, p.plan
  from public.documents d
  join public.profiles p on p.id = d.user_id
  where d.public_slug = slug and d.status = 'published' and d.deleted_at is null
$$;
revoke all on function public.get_certificate(text) from public;
grant execute on function public.get_certificate(text) to anon, authenticated;
