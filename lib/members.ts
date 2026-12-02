// 구성원 관리 — 편집 권한자(editor)만. 웹 /team/members 에서 쓴다.
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { hashToken, type Member } from "./auth";
import { UserError } from "./core";
import { normalizeEmail } from "./emailLogin";

export type Role = Member["role"];
export const ROLES: Role[] = ["viewer", "contributor", "editor"];
export const ROLE_LABEL: Record<Role, string> = { viewer: "열람", contributor: "작성", editor: "편집" };

export type MemberRow = Member & { created_at: string; disabled_at: string | null };

function requireEditor(m: Member) {
  if (m.role !== "editor") throw new UserError("구성원 관리는 편집 권한자만 할 수 있습니다.");
}

async function log(m: Member, tool: string, args: Record<string, unknown>) {
  await db().from("audit_log").insert({ actor: m.id, via: "web", tool, args, result: {} });
}

export async function listMembers(): Promise<MemberRow[]> {
  const { data, error } = await db().from("members").select("id,name,email,role,created_at,disabled_at").order("created_at");
  if (error) throw new Error(error.message);
  return data as MemberRow[];
}

/** 메일 주소로 미리 등록(아직 로그인 안 한 사람). 이미 있으면 권한 · 이름만 바꾸고 다시 활성화. */
export async function addMember(me: Member, input: { email: string; name?: string; role: Role }) {
  requireEditor(me);
  const email = normalizeEmail(input.email);
  if (!ROLES.includes(input.role)) throw new UserError("권한 값이 잘못됐습니다.");
  const name = input.name?.trim() || email.split("@")[0];
  const { data: ex } = await db().from("members").select("id").eq("email", email).maybeSingle();
  if (ex) {
    const r = await db().from("members").update({ name, role: input.role, disabled_at: null }).eq("id", ex.id);
    if (r.error) throw new Error(r.error.message);
  } else {
    const r = await db()
      .from("members")
      .insert({ name, email, role: input.role, token_hash: hashToken("unissued_" + randomBytes(24).toString("base64url")) });
    if (r.error) throw new Error(r.error.message);
  }
  await log(me, "member_add", { email, role: input.role });
}

export async function updateMember(me: Member, id: string, patch: { name?: string; role?: Role; disabled?: boolean }) {
  requireEditor(me);
  if (id === me.id && (patch.disabled || (patch.role && patch.role !== "editor")))
    throw new UserError("내 계정의 편집 권한을 스스로 내리거나 막을 수는 없습니다.");
  const row: Record<string, unknown> = {};
  if (patch.name !== undefined) {
    if (!patch.name.trim()) throw new UserError("이름을 비울 수 없습니다.");
    row.name = patch.name.trim();
  }
  if (patch.role !== undefined) {
    if (!ROLES.includes(patch.role)) throw new UserError("권한 값이 잘못됐습니다.");
    row.role = patch.role;
  }
  // 삭제 = 비활성화(기록 · 작성자 표시는 남긴다). 막히면 웹 · 커넥터 모두 바로 못 쓴다.
  if (patch.disabled !== undefined) row.disabled_at = patch.disabled ? new Date().toISOString() : null;
  const r = await db().from("members").update(row).eq("id", id);
  if (r.error) throw new Error(r.error.message);
  await log(me, "member_update", { id, ...patch });
}
