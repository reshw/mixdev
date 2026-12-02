-- 이메일 인증번호 로그인: 회사 메일로 6자리 번호를 보내고, 맞으면 세션 발급.
-- 번호는 해시만 저장. 10분 만료, 5회 틀리면 폐기, 한 번 쓰면 끝.
create table login_codes (
  id bigserial primary key,
  email text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  used_at timestamptz,
  ip text,
  created_at timestamptz not null default now()
);
create index login_codes_email_idx on login_codes (email, created_at desc);
alter table login_codes enable row level security;
