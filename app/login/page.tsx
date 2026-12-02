import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, sessionValue } from "@/lib/session";

async function login(formData: FormData) {
  "use server";
  const pw = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/");
  if (!process.env.TEAM_PASSWORD || pw !== process.env.TEAM_PASSWORD) redirect(`/login?error=1&next=${encodeURIComponent(next)}`);
  (await cookies()).set(SESSION_COOKIE, await sessionValue(), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next = "/", error } = await searchParams;
  return (
    <form action={login} className="login">
      <div className="eyebrow">MIX Lab</div>
      <h1 style={{ margin: 0 }}>팀 로그인</h1>
      <p className="muted" style={{ margin: 0 }}>복합사업팀 공용 비밀번호를 입력하세요.</p>
      <input type="hidden" name="next" value={next} />
      <input type="password" name="password" placeholder="팀 비밀번호" autoFocus required />
      {error && <div className="error">비밀번호가 맞지 않습니다.</div>}
      <button type="submit">들어가기</button>
    </form>
  );
}
