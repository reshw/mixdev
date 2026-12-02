// 브라우저에서 이미지 올리기 (편집기 본문 · 표지 공용)
/** 휴대폰 사진 등 큰 이미지는 긴 변 2000px · JPEG 로 줄여서 올린다 */
async function shrink(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 600_000) return file;
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  if (scale === 1 && file.size < 2_000_000) return file;
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.85));
  return blob ? new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" }) : file;
}

export async function uploadImage(file: File): Promise<string> {
  const fd = new FormData();
  fd.append("file", await shrink(file));
  const res = await fetch("/api/upload", { method: "POST", body: fd });
  const j = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !j.url) {
    alert(j.error ?? "이미지를 올리지 못했습니다.");
    throw new Error(j.error ?? "upload failed");
  }
  return j.url;
}

