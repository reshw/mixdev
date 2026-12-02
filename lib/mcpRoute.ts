import { memberByToken } from "./auth";
import { buildMcpHandler } from "./mcp";

function viaFrom(req: Request): string | null {
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua) return null;
  return ua.split(/[\s(]/)[0].slice(0, 60) || null;
}

/** 토큰으로 멤버를 확인한 뒤, 그 멤버 전용 MCP 핸들러로 요청을 넘긴다 (stateless). */
export async function serveMcp(req: Request, token: string | null): Promise<Response> {
  const member = await memberByToken(token);
  if (!member) {
    return new Response(JSON.stringify({ error: "invalid_token", message: "개인 토큰이 없거나 잘못됐습니다. 관리자에게 커넥터 주소를 받으세요." }), {
      status: 401,
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  }
  const handler = buildMcpHandler({ member, via: viaFrom(req) });
  return handler(req);
}

export function bearer(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m ? m[1].trim() : null;
}
