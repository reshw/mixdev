// 사이트에 올린 이미지 전달 — 비공개 R2 버킷에서 꺼내 로그인한 사람에게만 보낸다.
// 미들웨어가 세션 없는 요청을 로그인 화면으로 돌리고, 여기서 멤버를 한 번 더 확인한다.
// 파일 이름이 랜덤 · 불변이라 브라우저 캐시를 길게 둔다(private: 공유 캐시엔 안 남음).
// 본문에는 /media/… 주소만 들어가므로 저장소를 바꿔도 글은 그대로다.
import { NextResponse } from "next/server";
import { r2Get } from "@/lib/r2";
import { currentMember } from "@/lib/teamSession";

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const me = await currentMember();
  if (!me) return new NextResponse("로그인이 필요합니다.", { status: 401 });
  const path = (await params).path.map(decodeURIComponent).join("/");
  if (!/^[\w\-./]+$/.test(path) || path.includes("..")) return new NextResponse("잘못된 주소", { status: 400 });
  try {
    const obj = await r2Get(path);
    if (!obj?.body) return new NextResponse("없는 파일", { status: 404 });
    const headers: Record<string, string> = {
      "Content-Type": obj.headers.get("content-type") ?? "application/octet-stream",
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    };
    const len = obj.headers.get("content-length");
    if (len) headers["Content-Length"] = len;
    return new NextResponse(obj.body, { headers });
  } catch (e) {
    console.error(e);
    return new NextResponse("이미지를 불러오지 못했습니다.", { status: 502 });
  }
}
