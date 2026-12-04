// 예전 사례집 글 주소(/articles/9) → 그 글이 다루던 현장의 위키 문서로
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  let to = "/";
  if (Number.isInteger(id)) {
    const { data } = await db().from("articles").select("place_codes").eq("id", id).maybeSingle();
    const code = (data?.place_codes as string[] | undefined)?.[0];
    if (code) to = `/w/${encodeURIComponent(code)}`;
  }
  return NextResponse.redirect(new URL(to, req.url));
}
