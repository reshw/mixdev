import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { memberByToken } from "@/lib/auth";
import { SESSION_COOKIE, SESSION_DAYS, signSession } from "@/lib/session";

function safeNext(next: string) {
  return next.startsWith("/team") && !next.startsWith("//") ? next : "/team";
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

async function loginToken(formData: FormData) {
  "use server";
  const raw = String(formData.get("token") ?? "");
  const next = safeNext(String(formData.get("next") ?? "/team"));
  // 개인 토큰이나 커넥터 주소 전체를 붙여넣어도 된다
  const token = /mx_[A-Za-z0-9_-]+/.exec(raw)?.[0];
  const m = await memberByToken(token);
  if (!m) redirect(`/team/login?error=token&next=${encodeURIComponent(next)}`);
  await setSession(await signSession({ m: m.id, n: m.name, r: m.role }));
  redirect(next);
}

async function loginTeam(formData: FormData) {
  "use server";
  const pw = String(formData.get("password") ?? "");
  const next = safeNext(String(formData.get("next") ?? "/team"));
  if (!process.env.TEAM_PASSWORD || pw !== process.env.TEAM_PASSWORD) redirect(`/team/login?error=pw&next=${encodeURIComponent(next)}`);
  await setSession(await signSession({ m: null, n: "팀", r: "viewer" }));
  redirect(next);
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next = "/team", error } = await searchParams;
  return (
    <div className="login-wrap">
      <div className="eyebrow">MIX Lab 팀 작업실</div>
      <h1 style={{ marginTop: 8 }}>로그인</h1>

      <form action={loginToken} className="login">
        <h2>내 계정으로</h2>
        <p className="muted">관리자에게 받은 개인 토큰(mx_…) 또는 커넥터 주소 전체를 붙여넣으세요. 글 발행 등은 이쪽으로 들어와야 합니다.</p>
        <input type="hidden" name="next" value={next} />
        <input type="password" name="token" placeholder="mx_… 또는 https://…/api/mcp/mx_…" required autoComplete="off" />
        {error === "token" && <div className="error">토큰이 맞지 않습니다.</div>}
        <button type="submit">들어가기</button>
      </form>

      <form action={loginTeam} className="login">
        <h2>팀 공용 비밀번호로 (열람만)</h2>
        <input type="hidden" name="next" value={next} />
        <input type="password" name="password" placeholder="팀 비밀번호" required />
        {error === "pw" && <div className="error">비밀번호가 맞지 않습니다.</div>}
        <button type="submit" className="secondary">
          열람하기
        </button>
      </form>
    </div>
  );
}
