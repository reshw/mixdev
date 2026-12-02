-- 웹진 글 (공개 웹진에 나가는 것은 status = 'published' 인 글뿐)
create table articles (
  id bigint generated always as identity primary key,
  type text not null check (type in ('market','case','field','brief')),
  title text not null,
  dek text,                                  -- 부제 · 한두 문장 요약
  cover_url text,
  body_md text not null,
  place_codes text[] not null default '{}',
  source_ids bigint[] not null default '{}',
  status text not null default 'draft' check (status in ('draft','review','published')),
  authors uuid[] not null default '{}',
  created_by uuid references members(id),
  rev int not null default 1,
  published_at timestamptz,
  published_by uuid references members(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index articles_status_pub on articles (status, published_at desc);
create index articles_title_trgm on articles using gin (title gin_trgm_ops);

-- 글 수정 이력 (덮어쓰기 전 본문 보존)
create table article_revs (
  id bigint generated always as identity primary key,
  article_id bigint not null references articles(id) on delete cascade,
  rev int not null,
  title text not null,
  dek text,
  body_md text not null,
  editor_id uuid references members(id),
  via text,
  note text,
  created_at timestamptz not null default now(),
  unique (article_id, rev)
);

alter table articles enable row level security;
alter table article_revs enable row level security;

-- 낙관적 잠금 수정: base_rev 가 현재 rev 와 같을 때만 반영
create or replace function update_article(
  p_id bigint, p_base_rev int, p_title text, p_dek text, p_body text, p_cover text,
  p_place_codes text[], p_source_ids bigint[], p_editor uuid, p_via text, p_note text
) returns articles language plpgsql as $$
declare
  v articles;
begin
  select * into v from articles where id = p_id for update;
  if not found then raise exception 'ARTICLE_NOT_FOUND'; end if;
  if v.status = 'published' then raise exception 'ARTICLE_PUBLISHED'; end if;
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
    authors = case when p_editor = any(authors) then authors else authors || p_editor end,
    rev = rev + 1,
    updated_at = now()
  where id = p_id
  returning * into v;
  return v;
end $$;
