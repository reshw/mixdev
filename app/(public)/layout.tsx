import { requireMember } from "@/lib/teamSession";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  await requireMember();
  return <div className="zine">{children}</div>;
}
