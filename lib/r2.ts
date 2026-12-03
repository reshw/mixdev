// Cloudflare R2 (S3 호환) — 사이트에 올린 이미지 저장소. 버킷은 비공개, 열람은 /media 라우트가 로그인 확인 후 전달.
// 서명은 aws4fetch(작은 SigV4 서명기). 키는 환경변수 R2_* 에서.
import { AwsClient } from "aws4fetch";

let client: AwsClient | null = null;

function r2() {
  const id = process.env.R2_ACCESS_KEY_ID;
  const secret = process.env.R2_SECRET_ACCESS_KEY;
  if (!id || !secret || !process.env.R2_ACCOUNT_ID || !process.env.R2_BUCKET) throw new Error("R2 설정(R2_ACCOUNT_ID / R2_BUCKET / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY)이 없습니다.");
  client ??= new AwsClient({ accessKeyId: id, secretAccessKey: secret, service: "s3", region: "auto" });
  return client;
}

function objectUrl(path: string) {
  const key = path.split("/").map(encodeURIComponent).join("/");
  return `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${process.env.R2_BUCKET}/${key}`;
}

export async function r2Put(path: string, body: ArrayBuffer | Uint8Array, contentType: string) {
  const res = await r2().fetch(objectUrl(path), {
    method: "PUT",
    body: body as BodyInit,
    headers: { "Content-Type": contentType, "Cache-Control": "private, max-age=31536000, immutable" },
  });
  if (!res.ok) throw new Error(`R2 업로드 실패 ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

/** 없으면 null. 있으면 본문 스트림을 그대로 넘길 수 있는 Response. */
export async function r2Get(path: string): Promise<Response | null> {
  const res = await r2().fetch(objectUrl(path), { method: "GET" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`R2 읽기 실패 ${res.status}`);
  return res;
}

export async function r2Delete(path: string) {
  const res = await r2().fetch(objectUrl(path), { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(`R2 삭제 실패 ${res.status}`);
}
