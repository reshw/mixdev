// 이메일 인증번호 로그인 — 회사 메일(@wm.co.kr)로 6자리 번호를 보내고 확인한다.
// 메일 발송은 Gmail SMTP(앱 비밀번호). 나중에 Resend 등으로 바꿀 때는 sendMail() 만 고친다.
import { createHash, randomBytes, randomInt } from "node:crypto";
import nodemailer from "nodemailer";
import { db } from "./db";
import { hashToken, type Member } from "./auth";
import { UserError } from "./core";
import { loginCodeEmail } from "./loginCodeEmail";

export const EMAIL_DOMAIN = (process.env.LOGIN_EMAIL_DOMAIN ?? "wm.co.kr").toLowerCase();
const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 60;
const MAX_PER_HOUR = 5;

/** "shy" 또는 "shy@wm.co.kr" → "shy@wm.co.kr". 다른 도메인이면 거절. */
export function normalizeEmail(input: string): string {
  const raw = input.trim().toLowerCase();
  const email = raw.includes("@") ? raw : `${raw}@${EMAIL_DOMAIN}`;
  const m = /^([a-z0-9._%+-]+)@([a-z0-9.-]+)$/.exec(email);
  if (!m) throw new UserError("메일 주소 형식이 맞지 않습니다.");
  if (m[2] !== EMAIL_DOMAIN) throw new UserError(`@${EMAIL_DOMAIN} 주소만 쓸 수 있습니다.`);
  return email;
}

function codeHash(email: string, code: string) {
  return createHash("sha256").update(`${email}:${code}:${process.env.SESSION_SECRET ?? ""}`).digest("hex");
}

export async function requestLoginCode(input: string, ip: string | null): Promise<string> {
  const email = normalizeEmail(input);
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  const { data: recent, error } = await db()
    .from("login_codes")
    .select("created_at")
    .eq("email", email)
    .gte("created_at", hourAgo)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  if (recent.length >= MAX_PER_HOUR) throw new UserError("인증번호 요청이 너무 많습니다. 한 시간 뒤에 다시 시도하세요.");
  if (recent[0] && Date.now() - Date.parse(recent[0].created_at) < RESEND_SECONDS * 1000)
    throw new UserError("방금 보냈습니다. 1분 뒤에 다시 요청하세요.");

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const ins = await db()
    .from("login_codes")
    .insert({ email, code_hash: codeHash(email, code), expires_at: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString(), ip });
  if (ins.error) throw new Error(ins.error.message);

  await sendMail(email, loginCodeEmail({ code, email, minutes: CODE_MINUTES }));
  return email;
}

/** 번호가 맞으면 멤버를 돌려준다(처음 온 사람은 열람자(viewer)로 만든다 — 쓰기 권한은 구성원 관리에서). */
export async function verifyLoginCode(input: string, code: string): Promise<Member> {
  const email = normalizeEmail(input);
  const clean = code.replace(/\D/g, "");
  const { data: row, error } = await db()
    .from("login_codes")
    .select("*")
    .eq("email", email)
    .is("used_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!row || Date.parse(row.expires_at) < Date.now()) throw new UserError("인증번호가 만료됐습니다. 다시 받으세요.");
  if (row.attempts >= MAX_ATTEMPTS) throw new UserError("여러 번 틀려 이 번호는 막혔습니다. 다시 받으세요.");
  if (codeHash(email, clean) !== row.code_hash) {
    await db().from("login_codes").update({ attempts: row.attempts + 1 }).eq("id", row.id);
    throw new UserError(`인증번호가 맞지 않습니다. (${MAX_ATTEMPTS - row.attempts - 1}번 남음)`);
  }
  // 동시에 두 번 쓰이지 않도록 used_at 이 비어 있을 때만 찍는다
  const used = await db().from("login_codes").update({ used_at: new Date().toISOString() }).eq("id", row.id).is("used_at", null).select("id");
  if (used.error) throw new Error(used.error.message);
  if (!used.data.length) throw new UserError("이미 쓴 인증번호입니다. 다시 받으세요.");

  const { data: found } = await db().from("members").select("id,name,email,role,disabled_at").eq("email", email).maybeSingle();
  if (found) {
    if (found.disabled_at) throw new UserError("비활성화된 계정입니다. 관리자에게 문의하세요.");
    return { id: found.id, name: found.name, email: found.email, role: found.role };
  }
  // 처음 로그인: 열람자로 등록. 이름은 메일 앞부분, 커넥터 토큰은 /team/connect 에서 직접 발급
  const created = await db()
    .from("members")
    .insert({ name: email.split("@")[0], email, role: "viewer", token_hash: hashToken("unissued_" + randomBytes(24).toString("base64url")) })
    .select("id,name,email,role")
    .single();
  if (created.error) throw new Error(created.error.message);
  return created.data as Member;
}

/** 내 개인 커넥터 토큰을 새로 발급한다. 이전 토큰은 바로 못 쓰게 된다. 원문은 이번 한 번만 돌려준다. */
export async function reissueToken(memberId: string): Promise<string> {
  const token = "mx_" + randomBytes(24).toString("base64url");
  const r = await db().from("members").update({ token_hash: hashToken(token) }).eq("id", memberId).is("disabled_at", null).select("id");
  if (r.error) throw new Error(r.error.message);
  if (!r.data.length) throw new UserError("계정을 찾을 수 없습니다.");
  return token;
}

async function sendMail(to: string, { subject, text, html }: { subject: string; text: string; html: string }) {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass) {
    if (process.env.NODE_ENV !== "production") {
      console.log(`[dev] 메일 설정 없음 — ${to} 에게 보낼 내용:\n${subject}\n${text}`);
      return;
    }
    throw new Error("메일 발송 설정(SMTP_USER / SMTP_PASS)이 없습니다.");
  }
  const t = nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT ?? 465),
    secure: Number(process.env.SMTP_PORT ?? 465) === 465,
    auth: { user, pass },
  });
  await t.sendMail({ from: `"MIX Lab" <${process.env.SMTP_FROM ?? user}>`, to, subject, text, html });
}
