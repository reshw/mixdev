import { SiteHeader } from "@/components/SiteHeader";
import { requireMember } from "@/lib/teamSession";

export default async function WikiLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMember();
  return (
    <div className="wiki">
      <SiteHeader me={{ name: me.name, role: me.role }} />
      <main className="wk-main">{children}</main>
    </div>
  );
}
