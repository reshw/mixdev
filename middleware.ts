import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

// 사내 서비스: 웹진(/) · 작업실(/team) 전부 회사 메일 인증 후 열람.
// 예외는 로그인 화면, MCP(자체 토큰 인증), 정적 파일뿐 (matcher 참고).
export async function middleware(req: NextRequest) {
  const s = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  // 예전 팀 비밀번호 세션(m=null)은 더 이상 인정하지 않는다
  if (s?.m) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/team/login";
  url.search = `?next=${encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!team/login|team/logout|api/mcp|_next/|icon\\.svg|favicon\\.ico|robots\\.txt).*)"],
};
