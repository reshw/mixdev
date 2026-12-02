import { SiteHeader } from "@/components/SiteHeader";
import { requireMember } from "@/lib/teamSession";

export const metadata = { robots: { index: false, follow: false } };

export default async function TeamLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMember();
  return (
    <div className="team">
      <SiteHeader me={{ name: me.name, role: me.role }} />
      <main className="wrap">{children}</main>
    </div>
  );
}
