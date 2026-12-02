// 사용: npm run member:add -- "홍길동" [email] [role]
// 개인 토큰을 만들어 한 번만 출력한다. DB 에는 해시만 저장.
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

for (const line of readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/)) {
  const m = /^([A-Z_]+)=(.*)$/.exec(line);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
const [name, email, role = "contributor"] = process.argv.slice(2);
if (!name) { console.error('사용: npm run member:add -- "이름" [email] [viewer|contributor|editor]'); process.exit(1); }
const token = "mx_" + randomBytes(24).toString("base64url");
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { data, error } = await db.from("members")
  .insert({ name, email: email || null, role, token_hash: createHash("sha256").update(token).digest("hex") })
  .select("id,name,role").single();
if (error) { console.error(error.message); process.exit(1); }
const site = process.env.PUBLIC_SITE_URL ?? "https://mixdev.vercel.app";
console.log(JSON.stringify({ member: data, token, connector_url: `${site}/api/mcp/${token}` }, null, 2));
