// 이미지 업로드 → Supabase Storage(media 버킷, 비공개) → /media/… 주소(로그인한 사람만 열림)를 돌려준다.
// 세션(회사 메일 로그인) 필요, 작성 권한 이상만. 파일 이름은 추측 불가능한 랜덤.
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentMember } from "@/lib/teamSession";

const BUCKET = "media";
const MAX = 10 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

let bucketReady = false;
async function ensureBucket() {
  if (bucketReady) return;
  const { data } = await db().storage.getBucket(BUCKET);
  if (!data) {
    const r = await db().storage.createBucket(BUCKET, { public: false, fileSizeLimit: MAX, allowedMimeTypes: Object.keys(TYPES) });
    if (r.error && !/exists/i.test(r.error.message)) throw new Error(r.error.message);
  }
  bucketReady = true;
}

export async function POST(req: Request) {
  const me = await currentMember();
  if (!me) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (me.role === "viewer") return NextResponse.json({ error: "작성 권한이 필요합니다." }, { status: 403 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "파일이 없습니다." }, { status: 400 });
  const ext = TYPES[file.type];
  if (!ext) return NextResponse.json({ error: "JPG · PNG · WEBP · GIF 이미지만 올릴 수 있습니다." }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "10MB 이하 이미지만 올릴 수 있습니다." }, { status: 400 });

  try {
    await ensureBucket();
    const d = new Date();
    // place(현장 코드)를 주면 places/<코드>/, 아니면 articles/연/월/
    const code = String(form?.get("place") ?? "").toUpperCase();
    const dir = /^[ACT]\d{2}-\d{3,}$/.test(code) ? `places/${code}` : `articles/${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}`;
    const path = `${dir}/${randomBytes(12).toString("base64url")}.${ext}`;
    const up = await db()
      .storage.from(BUCKET)
      .upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, cacheControl: "31536000", upsert: false });
    if (up.error) throw new Error(up.error.message);
    const url = `/media/${path}`;
    await db().from("audit_log").insert({ actor: me.id, via: "web", tool: "upload_image", args: { path, size: file.size }, result: { url } });
    return NextResponse.json({ url, path });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "업로드하지 못했습니다. 다시 시도하세요." }, { status: 500 });
  }
}
