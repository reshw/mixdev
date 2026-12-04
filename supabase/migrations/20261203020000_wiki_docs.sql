-- 나무위키식 위키: 문서(docs) 하나 = 마크다운 한 편. 저장할 때마다 판(doc_revs)이 남는다.
-- 목차는 문서 안의 제목에서 나오고, 틀(틀:…) 문서는 새 문서의 출발점일 뿐 강제하지 않는다.
-- 이름공간은 제목 앞부분으로 구분한다: 일반 / 틀: / 분류: (자료:S-000001 은 sources 를 그대로 보여 준다)

create table docs (
  id bigint generated always as identity primary key,
  title text not null unique,
  body_md text not null default '',
  rev int not null default 0,
  code text unique references places(code),   -- 현장 · 사례 · 주제 코드(C26-001 등)가 있으면 그 코드로도 열린다
  created_by uuid references members(id),
  created_at timestamptz not null default now(),
  updated_by uuid references members(id),
  updated_at timestamptz not null default now()
);
create index docs_title_trgm on docs using gin (title gin_trgm_ops);
create index docs_body_trgm on docs using gin (body_md gin_trgm_ops);
create index docs_updated on docs (updated_at desc);

-- 판: r1, r2, … 지우지 않는다. via 가 'web' 이 아니면 그 사람이 시킨 AI(Claude 등)가 MCP 로 고친 것.
create table doc_revs (
  id bigint generated always as identity primary key,
  doc_id bigint not null references docs(id) on delete cascade,
  rev int not null,
  title text not null,
  body_md text not null,
  editor_id uuid references members(id),
  via text,
  summary text,
  delta int not null default 0,       -- 글자 수 증감
  created_at timestamptz not null default now(),
  unique (doc_id, rev)
);
create index doc_revs_recent on doc_revs (created_at desc);

-- 문서 안의 [[링크]] · [[분류:…]] · [S-000001] — 역링크 · 분류 목록 · 자료 쪽 '인용한 문서' 용. 저장할 때마다 새로 씀.
create table doc_links (
  doc_id bigint not null references docs(id) on delete cascade,
  kind text not null check (kind in ('link','category','source')),
  target text not null,
  primary key (doc_id, kind, target)
);
create index doc_links_target on doc_links (kind, target);

alter table docs enable row level security;
alter table doc_revs enable row level security;
alter table doc_links enable row level security;

-- 저장: 판 번호로 충돌 감지(낙관적 잠금). 새 문서는 base_rev 0.
create or replace function save_doc(
  p_title text, p_base_rev int, p_body text, p_code text, p_editor uuid, p_via text, p_summary text
) returns docs language plpgsql as $$
declare
  v docs;
  v_old_len int;
begin
  select * into v from docs where title = p_title for update;
  if not found then
    if p_base_rev <> 0 then raise exception 'DOC_NOT_FOUND'; end if;
    insert into docs (title, body_md, rev, code, created_by, updated_by)
      values (p_title, p_body, 1, p_code, p_editor, p_editor)
      returning * into v;
    insert into doc_revs (doc_id, rev, title, body_md, editor_id, via, summary, delta)
      values (v.id, 1, p_title, p_body, p_editor, p_via, p_summary, char_length(p_body));
    return v;
  end if;
  if v.rev <> p_base_rev then raise exception 'DOC_CONFLICT:%', v.rev; end if;
  v_old_len := char_length(v.body_md);
  update docs set body_md = p_body, rev = rev + 1, updated_by = p_editor, updated_at = now(),
    code = coalesce(code, p_code)
    where id = v.id returning * into v;
  insert into doc_revs (doc_id, rev, title, body_md, editor_id, via, summary, delta)
    values (v.id, v.rev, v.title, p_body, p_editor, p_via, p_summary, char_length(p_body) - v_old_len);
  return v;
end $$;
