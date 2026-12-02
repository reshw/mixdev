import { SiteHeader } from "@/components/SiteHeader";
import { requireMember } from "@/lib/teamSession";

export default async function ZineLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMember();
  return (
    <div className="zine">
      <SiteHeader me={{ name: me.name, role: me.role }} />
      {children}
    </div>
  );
}
