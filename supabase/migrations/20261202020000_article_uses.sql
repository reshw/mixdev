-- 스타일가이드(사례웹진 배색 가이드) 03 · 용도 분류 / 국내 · 해외 구분
alter table articles
  add column uses text[] not null default '{}'
    check (uses <@ array['res','off','ret','htl','civ','sup']::text[]),
  add column scope text check (scope in ('domestic','overseas'));

create index articles_uses on articles using gin (uses);
