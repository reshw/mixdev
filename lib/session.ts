// 웹 열람용 팀 세션 (P0). Edge 미들웨어에서도 돌아가도록 Web Crypto 만 사용.
export const SESSION_COOKIE = "mx_session";

export async function sessionValue(): Promise<string> {
  const data = new TextEncoder().encode(`${process.env.TEAM_PASSWORD}::${process.env.SESSION_SECRET}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
