-- 작성자 → 에디터 흐름
-- · 에디터가 고치면 authors 가 아니라 editors 에 기록 (작성자 표시는 그대로)
-- · 에디터는 검토 중 · 발행된 글도 바로 고칠 수 있다 (작성자는 초안만)
-- · 검토 메모 · 수정 요청 · 상태 변경 기록은 article_notes 에 남긴다

alter table articles add column editors uuid[] not null default '{}';

create table article_notes (
  id bigint generated always as identity primary key,
  article_id bigint not null references articles(id) on delete cascade,
  author_id uuid references members(id),
  -- note=메모, submit=검토 요청, withdraw=회수, request_changes=수정 요청, publish=발행, unpublish=발행 내림, edit=에디터 수정
  kind text not null check (kind in ('note','submit','withdraw','request_changes','publish','unpublish','edit')),
  body text,
  rev int,
  created_at timestamptz not null default now()
);
create index article_notes_article_idx on article_notes (article_id, created_at);
alter table article_notes enable row level security;

drop function if exists update_article(bigint, int, text, text, text, text, text[], bigint[], uuid, text, text, text[], text);

create or replace function update_article(
  p_id bigint, p_base_rev int, p_title text, p_dek text, p_body text, p_cover text,
  p_place_codes text[], p_source_ids bigint[], p_editor uuid, p_via text, p_note text,
  p_uses text[] default null, p_scope text default null,
  p_as_editor boolean default false
) returns articles language plpgsql as $$
declare
  v articles;
begin
  select * into v from articles where id = p_id for update;
  if not found then raise exception 'ARTICLE_NOT_FOUND'; end if;
  -- 작성자는 초안만, 에디터는 상태와 무관하게
  if not p_as_editor and v.status <> 'draft' then raise exception 'ARTICLE_LOCKED:%', v.status; end if;
  if v.rev <> p_base_rev then raise exception 'REV_CONFLICT:%', v.rev; end if;
  insert into article_revs (article_id, rev, title, dek, body_md, editor_id, via, note)
    values (v.id, v.rev, v.title, v.dek, v.body_md, p_editor, p_via, p_note);
  update articles set
    title = coalesce(p_title, title),
    dek = coalesce(p_dek, dek),
    body_md = coalesce(p_body, body_md),
    cover_url = coalesce(p_cover, cover_url),
    place_codes = coalesce(p_place_codes, place_codes),
    source_ids = coalesce(p_source_ids, source_ids),
    uses = coalesce(p_uses, uses),
    scope = coalesce(p_scope, scope),
    authors = case when p_as_editor or p_editor = any(authors) then authors else authors || p_editor end,
    editors = case when not p_as_editor or p_editor = any(editors) then editors else editors || p_editor end,
    rev = rev + 1,
    updated_at = now()
  where id = p_id
  returning * into v;
  return v;
end $$;
