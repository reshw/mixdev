import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { UserError } from "@/lib/core";
import { EMAIL_DOMAIN } from "@/lib/emailLogin";
import { ROLES, ROLE_LABEL, addMember, listMembers, updateMember, type Role } from "@/lib/members";
import { requireMember } from "@/lib/teamSession";

export const dynamic = "force-dynamic";

const ROLE_HELP: Record<Role, string> = {
  viewer: "사례집 · 위키 열람만",
  contributor: "자료 · 위키 · 글 초안 작성 (커넥터)",
  editor: "작성 + 발행 + 구성원 관리",
};

async function run(fn: () => Promise<void>) {
  let err = "";
  try {
    await fn();
  } catch (e) {
    err = e instanceof UserError ? e.message : "처리하지 못했습니다. 다시 시도하세요.";
    if (!(e instanceof UserError)) console.error(e);
  }
  revalidatePath("/team/members");
  redirect(err ? `/team/members?err=${encodeURIComponent(err)}` : "/team/members");
}

async function add(fd: FormData) {
  "use server";
  const me = await requireMember();
  await run(() => addMember(me, { email: String(fd.get("email") ?? ""), name: String(fd.get("name") ?? ""), role: String(fd.get("role")) as Role }));
}

async function save(fd: FormData) {
  "use server";
  const me = await requireMember();
  await run(() => updateMember(me, String(fd.get("id")), { name: String(fd.get("name") ?? ""), role: String(fd.get("role")) as Role }));
}

async function toggle(fd: FormData) {
  "use server";
  const me = await requireMember();
  await run(() => updateMember(me, String(fd.get("id")), { disabled: fd.get("disable") === "1" }));
}

export default async function MembersPage({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const me = await requireMember();
  if (me.role !== "editor") redirect("/team");
  const { err } = await searchParams;
  const rows = await listMembers();
  const active = rows.filter((r) => !r.disabled_at);
  const off = rows.filter((r) => r.disabled_at);

  return (
    <div style={{ maxWidth: 860, marginBottom: 64 }}>
      <div className="eyebrow" style={{ marginTop: 32 }}>편집 권한자 전용</div>
      <h1>구성원</h1>
      <p className="muted">
        @{EMAIL_DOMAIN} 메일로 처음 로그인한 사람은 <b>열람</b> 권한으로 자동 등록됩니다. 자료를 넣고 글을 쓰려면 <b>작성</b>, 발행 · 구성원 관리까지 하려면{" "}
        <b>편집</b>으로 바꾸세요. 내보내면 웹과 커넥터 모두 바로 막힙니다(작성 기록은 남음).
      </p>
      {err && <div className="error">{err}</div>}

      <form action={add} className="member-add panel">
        <h2 style={{ margin: 0 }}>추가</h2>
        <div className="email-row">
          <input name="email" placeholder="아이디" required />
          <span>@{EMAIL_DOMAIN}</span>
        </div>
        <input name="name" placeholder="이름 (비우면 아이디)" />
        <select name="role" defaultValue="contributor">
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]} — {ROLE_HELP[r]}
            </option>
          ))}
        </select>
        <button type="submit">추가</button>
      </form>

      <h2>
        구성원 <span className="muted">({active.length})</span>
      </h2>
      <table className="members">
        <thead>
          <tr>
            <th>이름</th>
            <th>메일</th>
            <th>권한</th>
            <th />
            <th />
          </tr>
        </thead>
        <tbody>
          {active.map((r) => {
            const fid = `m-${r.id}`;
            const self = r.id === me.id;
            return (
              <tr key={r.id}>
                <td>
                  <input form={fid} name="name" defaultValue={r.name} />
                </td>
                <td className="muted">{r.email ?? "(메일 없음 · 토큰 전용)"}</td>
                <td>
                  <select form={fid} name="role" defaultValue={r.role} disabled={self}>
                    {ROLES.map((x) => (
                      <option key={x} value={x}>
                        {ROLE_LABEL[x]}
                      </option>
                    ))}
                  </select>
                  {self && <input form={fid} type="hidden" name="role" value={r.role} />}
                </td>
                <td>
                  <form id={fid} action={save}>
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" className="secondary">
                      저장
                    </button>
                  </form>
                </td>
                <td>
                  {!self && (
                    <form action={toggle}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="disable" value="1" />
                      <button type="submit" className="secondary danger">
                        내보내기
                      </button>
                    </form>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {off.length > 0 && (
        <>
          <h2>
            내보낸 사람 <span className="muted">({off.length})</span>
          </h2>
          <table className="members">
            <tbody>
              {off.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td className="muted">{r.email ?? "-"}</td>
                  <td className="muted">{ROLE_LABEL[r.role]}</td>
                  <td>
                    <form action={toggle}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="disable" value="0" />
                      <button type="submit" className="secondary">
                        다시 들이기
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
