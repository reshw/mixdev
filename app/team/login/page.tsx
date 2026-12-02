import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { memberByToken } from "@/lib/auth";
import { UserError } from "@/lib/core";
import { EMAIL_DOMAIN, requestLoginCode, verifyLoginCode } from "@/lib/emailLogin";
import { SESSION_COOKIE, SESSION_DAYS, signSession } from "@/lib/session";

// 인증번호를 기다리는 메일 주소 — URL 에 싣지 않고 짧은 쿠키에 둔다
const PENDING_COOKIE = "mx_login_email";

function safeNext(next: string) {
  return next.startsWith("/team") && !next.startsWith("//") ? next : "/team";
}

function back(next: string, msg?: string): never {
  redirect(`/team/login?next=${encodeURIComponent(next)}${msg ? `&err=${encodeURIComponent(msg)}` : ""}`);
}

function errText(e: unknown) {
  if (e instanceof UserError) return e.message;
  console.error(e);
  return "잠시 문제가 생겼습니다. 다시 시도하세요.";
}

async function setSession(value: string) {
  (await cookies()).set(SESSION_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

async function sendCode(formData: FormData) {
  "use server";
  const next = safeNext(String(formData.get("next") ?? "/team"));
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  let email: string;
  try {
    email = await requestLoginCode(String(formData.get("email") ?? ""), ip);
  } catch (e) {
    back(next, errText(e));
  }
  (await cookies()).set(PENDING_COOKIE, email, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/team/login",
    maxAge: 600,
  });
  back(next);
}

async function checkCode(formData: FormData) {
  "use server";
  const next = safeNext(String(formData.get("next") ?? "/team"));
  const jar = await cookies();
  const email = jar.get(PENDING_COOKIE)?.value;
  if (!email) back(next, "인증번호를 다시 받으세요.");
  let m;
  try {
    m = await verifyLoginCode(email, String(formData.get("code") ?? ""));
  } catch (e) {
    back(next, errText(e));
  }
  jar.delete({ name: PENDING_COOKIE, path: "/team/login" });
  await setSession(await signSession({ m: m.id, n: m.name, r: m.role }));
  redirect(next);
}

async function restart(formData: FormData) {
  "use server";
  (await cookies()).delete({ name: PENDING_COOKIE, path: "/team/login" });
  back(safeNext(String(formData.get("next") ?? "/team")));
}

async function loginToken(formData: FormData) {
  "use server";
  const raw = String(formData.get("token") ?? "");
  const next = safeNext(String(formData.get("next") ?? "/team"));
  // 개인 토큰이나 커넥터 주소 전체를 붙여넣어도 된다
  const token = /mx_[A-Za-z0-9_-]+/.exec(raw)?.[0];
  const m = await memberByToken(token);
  if (!m) back(next, "토큰이 맞지 않습니다.");
  await setSession(await signSession({ m: m.id, n: m.name, r: m.role }));
  redirect(next);
}

async function loginTeam(formData: FormData) {
  "use server";
  const pw = String(formData.get("password") ?? "");
  const next = safeNext(String(formData.get("next") ?? "/team"));
  if (!process.env.TEAM_PASSWORD || pw !== process.env.TEAM_PASSWORD) back(next, "비밀번호가 맞지 않습니다.");
  await setSession(await signSession({ m: null, n: "팀", r: "viewer" }));
  redirect(next);
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; err?: string }> }) {
  const { next = "/team", err } = await searchParams;
  const pending = (await cookies()).get(PENDING_COOKIE)?.value;

  return (
    <div className="login-wrap">
      <div className="eyebrow">MIX Lab 팀 작업실</div>
      <h1 style={{ marginTop: 8 }}>로그인</h1>

      {!pending ? (
        <form action={sendCode} className="login">
          <h2>회사 메일로</h2>
          <p className="muted">회사 메일 주소를 넣으면 인증번호 6자리를 보내드립니다.</p>
          <input type="hidden" name="next" value={next} />
          <div className="email-row">
            <input name="email" placeholder="아이디" required autoComplete="username" autoFocus inputMode="email" />
            <span>@{EMAIL_DOMAIN}</span>
          </div>
          {err && <div className="error">{err}</div>}
          <button type="submit">인증번호 받기</button>
        </form>
      ) : (
        <>
          <form action={checkCode} className="login">
            <h2>인증번호 입력</h2>
            <p className="muted">
              <b>{pending}</b> 로 보낸 6자리 번호를 넣으세요. 10분 동안 유효합니다. 메일이 안 보이면 스팸함도 확인하세요.
            </p>
            <input type="hidden" name="next" value={next} />
            <input name="code" placeholder="000000" required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9 ]{6,7}" maxLength={7} autoFocus className="code-input" />
            {err && <div className="error">{err}</div>}
            <button type="submit">로그인</button>
          </form>
          <form action={restart} className="login-alt">
            <input type="hidden" name="next" value={next} />
            <button type="submit" className="secondary">
              다른 주소로 / 다시 받기
            </button>
          </form>
        </>
      )}

      <details className="login-more">
        <summary>다른 방법으로 로그인</summary>
        <form action={loginToken} className="login">
          <h2>개인 토큰으로</h2>
          <p className="muted">커넥터 주소(https://…/api/mcp/mx_…)나 토큰(mx_…)을 붙여넣으세요.</p>
          <input type="hidden" name="next" value={next} />
          <input type="password" name="token" placeholder="mx_… 또는 https://…/api/mcp/mx_…" required autoComplete="off" />
          <button type="submit" className="secondary">
            들어가기
          </button>
        </form>
        <form action={loginTeam} className="login">
          <h2>팀 공용 비밀번호로 (열람만)</h2>
          <input type="hidden" name="next" value={next} />
          <input type="password" name="password" placeholder="팀 비밀번호" required />
          <button type="submit" className="secondary">
            열람하기
          </button>
        </form>
      </details>
    </div>
  );
}
