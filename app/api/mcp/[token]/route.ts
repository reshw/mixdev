// https://<도메인>/api/mcp/mx_... — 헤더를 못 넣는 클라이언트(Claude 웹 커스텀 커넥터)용. P1 에서 OAuth 로 교체.
import { bearer, serveMcp } from "@/lib/mcpRoute";

export const runtime = "nodejs";
export const maxDuration = 60;

async function handle(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return serveMcp(req, bearer(req) ?? decodeURIComponent(token));
}
export { handle as GET, handle as POST, handle as DELETE };
