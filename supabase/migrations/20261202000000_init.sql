-- mixdev P0 스키마: 현장(places) · 자료(sources) · 위키 블록(wiki_blocks) · 멤버 · 감사로그
create extension if not exists pg_trgm;

create table members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text unique,
  role text not null default 'contributor' check (role in ('viewer','contributor','editor')),
  token_hash text unique not null,
  created_at timestamptz not null default now(),
  disabled_at timestamptz
);

-- 코드 발급용 카운터 (종류 + 연도)
create table code_counters (
  prefix text primary key,   -- 예: A26, C26, T26
  last_no int not null default 0
);

create table places (
  code text primary key,                          -- A26-001 / C26-001 / T26-001
  kind text not null check (kind in ('analysis','case','topic')),
  name text not null,
  aliases text[] not null default '{}',
  address text,
  region text,
  use_type text,
  status text not null default 'active',
  description text,
  meta jsonb not null default '{}',
  created_by uuid references members(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index places_name_trgm on places using gin (name gin_trgm_ops);
create index places_address_trgm on places using gin (address gin_trgm_ops);

create table sources (
  id bigint generated always as identity primary key,
  code text generated always as ('S-' || lpad(id::text, 6, '0')) stored unique,
  kind text not null check (kind in ('url','pdf','image','note','table','transcript')),
  title text not null,
  url text,
  content_md text,
  summary text not null,
  key_points text[] not null default '{}',
  published_at date,
  collected_by uuid references members(id),
  via text,
  content_hash text unique,
  visibility text not null default 'team' check (visibility in ('team','restricted')),
  created_at timestamptz not null default now()
);
create unique index sources_url_uniq on sources (url) where url is not null;
create index sources_title_trgm on sources using gin (title gin_trgm_ops);
create index sources_summary_trgm on sources using gin (summary gin_trgm_ops);

create table source_links (
  source_id bigint not null references sources(id) on delete cascade,
  place_code text not null references places(code) on delete cascade,
  linked_by uuid references members(id),
  created_at timestamptz not null default now(),
  primary key (source_id, place_code)
);
create index source_links_place on source_links (place_code);

create table wiki_blocks (
  id bigint generated always as identity primary key,
  place_code text not null references places(code) on delete cascade,
  section text not null,
  body_md text not null,
  source_ids bigint[] not null default '{}',
  op text not null default 'append' check (op in ('append','replace')),
  rev int not null,
  author_id uuid references members(id),
  via text,
  created_at timestamptz not null default now(),
  unique (place_code, rev)
);
create index wiki_blocks_body_trgm on wiki_blocks using gin (body_md gin_trgm_ops);

create table audit_log (
  id bigint generated always as identity primary key,
  actor uuid references members(id),
  via text,
  tool text not null,
  args jsonb,
  result jsonb,
  at timestamptz not null default now()
);

-- 서버(service_role)만 접근. anon/authenticated 는 RLS 로 전부 차단.
alter table members enable row level security;
alter table code_counters enable row level security;
alter table places enable row level security;
alter table sources enable row level security;
alter table source_links enable row level security;
alter table wiki_blocks enable row level security;
alter table audit_log enable row level security;

-- 코드 발급 + 현장 생성 (원자적)
create or replace function create_place(
  p_kind text, p_name text, p_address text, p_region text, p_use_type text,
  p_description text, p_aliases text[], p_created_by uuid
) returns places language plpgsql as $$
declare
  v_prefix text;
  v_no int;
  v_row places;
begin
  v_prefix := case p_kind when 'analysis' then 'A' when 'case' then 'C' when 'topic' then 'T' end
              || to_char(now() at time zone 'Asia/Seoul', 'YY');
  insert into code_counters (prefix, last_no) values (v_prefix, 1)
    on conflict (prefix) do update set last_no = code_counters.last_no + 1
    returning last_no into v_no;
  insert into places (code, kind, name, address, region, use_type, description, aliases, created_by)
    values (v_prefix || '-' || lpad(v_no::text, 3, '0'), p_kind, p_name, p_address, p_region,
            p_use_type, p_description, coalesce(p_aliases, '{}'), p_created_by)
    returning * into v_row;
  return v_row;
end $$;

-- 위키 이어쓰기 (현장별 rev 증가, 원자적)
create or replace function append_wiki(
  p_code text, p_section text, p_body text, p_source_ids bigint[], p_author uuid, p_via text
) returns wiki_blocks language plpgsql as $$
declare
  v_rev int;
  v_row wiki_blocks;
begin
  perform 1 from places where code = p_code for update;
  if not found then raise exception 'place % not found', p_code; end if;
  select coalesce(max(rev), 0) + 1 into v_rev from wiki_blocks where place_code = p_code;
  insert into wiki_blocks (place_code, section, body_md, source_ids, rev, author_id, via)
    values (p_code, p_section, p_body, coalesce(p_source_ids, '{}'), v_rev, p_author, p_via)
    returning * into v_row;
  update places set updated_at = now() where code = p_code;
  return v_row;
end $$;

-- 통합 검색 (P0: 부분일치 + trigram 유사도)
create or replace function search_all(p_query text, p_codes text[] default null, p_limit int default 20)
returns table (kind text, ref text, place_code text, title text, snippet text, score real, at timestamptz)
language sql stable as $$
  with q as (select '%' || p_query || '%' as like_q)
  select * from (
    select 'place'::text, p.code, p.code, p.name, coalesce(p.description, p.address, ''),
           greatest(similarity(p.name, p_query), similarity(coalesce(p.address,''), p_query)) + 0.5,
           p.updated_at
      from places p, q
     where (p.name ilike q.like_q or p.address ilike q.like_q or array_to_string(p.aliases,' ') ilike q.like_q
            or p.code ilike q.like_q)
       and (p_codes is null or p.code = any(p_codes))
    union all
    select 'source', s.code, (select string_agg(l.place_code, ',') from source_links l where l.source_id = s.id),
           s.title, left(s.summary, 300),
           greatest(similarity(s.title, p_query), similarity(s.summary, p_query)) + 0.3,
           s.created_at
      from sources s, q
     where (s.title ilike q.like_q or s.summary ilike q.like_q or s.content_md ilike q.like_q
            or array_to_string(s.key_points, ' ') ilike q.like_q)
       and (p_codes is null or exists (select 1 from source_links l where l.source_id = s.id and l.place_code = any(p_codes)))
    union all
    select 'wiki', w.place_code || '#' || w.rev, w.place_code, w.section, left(w.body_md, 300),
           similarity(w.body_md, p_query) + 0.2,
           w.created_at
      from wiki_blocks w, q
     where w.body_md ilike q.like_q
       and (p_codes is null or w.place_code = any(p_codes))
  ) r(kind, ref, place_code, title, snippet, score, at)
  order by score desc, at desc
  limit p_limit;
$$;
