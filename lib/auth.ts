import { createHash } from "node:crypto";
import { db } from "./db";

export type Member = { id: string; name: string; email: string | null; role: "viewer" | "contributor" | "editor" };

export function hashToken(token: string): string {
  return createHash("sha256").update(token.trim()).digest("hex");
}

/** 개인 토큰(mx_...)으로 멤버를 찾는다. 없거나 비활성이면 null. */
export async function memberByToken(token: string | null | undefined): Promise<Member | null> {
  if (!token || !token.startsWith("mx_")) return null;
  const { data } = await db()
    .from("members")
    .select("id,name,email,role,disabled_at")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  if (!data || data.disabled_at) return null;
  return { id: data.id, name: data.name, email: data.email, role: data.role };
}

export async function memberById(id: string): Promise<Member | null> {
  const { data } = await db().from("members").select("id,name,email,role,disabled_at").eq("id", id).maybeSingle();
  if (!data || data.disabled_at) return null;
  return { id: data.id, name: data.name, email: data.email, role: data.role };
}
