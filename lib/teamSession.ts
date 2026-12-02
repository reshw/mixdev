import { cookies } from "next/headers";
import { memberById, type Member } from "./auth";
import { SESSION_COOKIE, verifySession, type SessionPayload } from "./session";

export async function currentSession(): Promise<SessionPayload | null> {
  return verifySession((await cookies()).get(SESSION_COOKIE)?.value);
}

/** 개인 토큰으로 로그인한 경우의 멤버 (팀 비밀번호 세션이면 null). 권한은 DB 에서 다시 읽는다. */
export async function currentMember(): Promise<Member | null> {
  const s = await currentSession();
  return s?.m ? memberById(s.m) : null;
}
