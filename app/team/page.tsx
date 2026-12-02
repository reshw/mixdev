import Link from "next/link";
import { KIND_LABEL, listPlaces, recentActivity } from "@/lib/core";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [places, activity] = await Promise.all([listPlaces({ limit: 60 }), recentActivity(15)]);
  const name = new Map(places.map((p) => [p.code, p.name]));

  return (
    <>
      <div className="eyebrow" style={{ marginTop: 32 }}>시장조사 · 사례조사</div>
      <h1>현장별로 쌓이는 리서치 (작업실)</h1>
      <p className="muted">각자의 Claude 에서 자료를 넣으면 여기 현장 위키로 모입니다. 아직 연결 전이면 <Link href="/team/connect">커넥터 연결</Link>부터.</p>

      <h2>현장 · 사례 · 주제 ({places.length})</h2>
      {places.length === 0 ? (
        <p className="empty-sec">아직 없습니다. Claude 에게 “성수 오피스 부지를 분석현장으로 만들어줘” 라고 말해보세요.</p>
      ) : (
        <div className="grid">
          {places.map((p) => (
            <Link key={p.code} href={`/team/p/${p.code}`} className="card">
              <span className={`chip ${p.kind}`}>{KIND_LABEL[p.kind]}</span> <span className="code muted">{p.code}</span>
              <h3>{p.name}</h3>
              <div className="meta">{[p.region || p.address, p.use_type].filter(Boolean).join(" · ") || " "}</div>
              <div className="meta">수정 {p.updated_at.slice(0, 10)}</div>
            </Link>
          ))}
        </div>
      )}

      <div className="two-col" style={{ marginBottom: 64 }}>
        <section>
          <h2>최근 위키 기록</h2>
          <ul className="feed">
            {activity.blocks.map((b) => (
              <li key={b.id}>
                <Link href={`/team/p/${b.place_code}#${encodeURIComponent(b.section)}`}>
                  <span className="code muted">{b.place_code}</span> {name.get(b.place_code)} › {b.section}
                </Link>
                <div className="muted">{b.body_md.replace(/\s+/g, " ").slice(0, 120)}</div>
              </li>
            ))}
            {!activity.blocks.length && <li className="muted">아직 없음</li>}
          </ul>
        </section>
        <section>
          <h2>최근 자료</h2>
          <ul className="feed">
            {activity.sources.map((s) => (
              <li key={s.id}>
                <span className="code muted">{s.code}</span> {s.title}
                <div className="muted">{s.created_at.slice(0, 10)}</div>
              </li>
            ))}
            {!activity.sources.length && <li className="muted">아직 없음</li>}
          </ul>
        </section>
      </div>
    </>
  );
}
