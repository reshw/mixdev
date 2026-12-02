// Authorization: Bearer mx_... 헤더로 접속 (Claude Code 등)
import { bearer, serveMcp } from "@/lib/mcpRoute";

export const runtime = "nodejs";
export const maxDuration = 60;

async function handle(req: Request) {
  return serveMcp(req, bearer(req));
}
export { handle as GET, handle as POST, handle as DELETE };
