-- update_article 에 용도(uses) · 국내/해외(scope) 추가
drop function if exists update_article(bigint, int, text, text, text, text, text[], bigint[], uuid, text, text);

create or replace function update_article(
  p_id bigint, p_base_rev int, p_title text, p_dek text, p_body text, p_cover text,
  p_place_codes text[], p_source_ids bigint[], p_editor uuid, p_via text, p_note text,
  p_uses text[] default null, p_scope text default null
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
    uses = coalesce(p_uses, uses),
    scope = coalesce(p_scope, scope),
    authors = case when p_editor = any(authors) then authors else authors || p_editor end,
    rev = rev + 1,
    updated_at = now()
  where id = p_id
  returning * into v;
  return v;
end $$;
