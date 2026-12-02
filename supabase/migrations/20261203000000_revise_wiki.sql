-- 위키 섹션 고쳐쓰기: op='replace' 블록을 새로 넣는다. 화면 · 조회에서는 섹션의 마지막 replace 부터가 현재 본문.
-- 이전 블록은 지우지 않는다(이력). 낙관적 잠금: 보낸 base_rev 가 그 섹션의 최신 rev 와 같아야 한다.
create or replace function revise_wiki(
  p_code text, p_section text, p_body text, p_source_ids bigint[], p_author uuid, p_via text, p_base_rev int
) returns wiki_blocks language plpgsql as $$
declare
  v_rev int;
  v_cur int;
  v_row wiki_blocks;
begin
  perform 1 from places where code = p_code for update;
  if not found then raise exception 'place % not found', p_code; end if;
  select coalesce(max(rev), 0) into v_cur from wiki_blocks where place_code = p_code and section = p_section;
  if v_cur <> coalesce(p_base_rev, 0) then raise exception 'SECTION_CONFLICT:%', v_cur; end if;
  select coalesce(max(rev), 0) + 1 into v_rev from wiki_blocks where place_code = p_code;
  insert into wiki_blocks (place_code, section, body_md, source_ids, op, rev, author_id, via)
    values (p_code, p_section, p_body, coalesce(p_source_ids, '{}'), 'replace', v_rev, p_author, p_via)
    returning * into v_row;
  update places set updated_at = now() where code = p_code;
  return v_row;
end $$;
