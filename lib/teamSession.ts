import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { memberById, type Member } from "./auth";
import { SESSION_COOKIE, verifySession, type SessionPayload } from "./session";

export async function currentSession(): Promise<SessionPayload | null> {
  return verifySession((await cookies()).get(SESSION_COOKIE)?.value);
}

/** 로그인한 멤버. 권한은 쿠키가 아니라 DB 에서 다시 읽는다(관리 화면에서 바꾸면 바로 반영). */
export async function currentMember(): Promise<Member | null> {
  const s = await currentSession();
  return s?.m ? memberById(s.m) : null;
}

/** 레이아웃용: 멤버가 없거나 비활성화됐으면 로그인 화면으로. */
export async function requireMember(): Promise<Member> {
  const m = await currentMember();
  if (!m) redirect("/team/logout");
  return m;
}
