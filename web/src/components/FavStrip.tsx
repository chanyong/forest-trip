import { useMemo } from 'react';
import { diffISO, fmtDate, addDaysISO, isoOf, type Status } from '../lib/data';
import { favVacancies } from '../lib/fav-list.mjs';

interface Props {
  status: Status;
  favs: Set<string>;
  weekend: { from: string; to: string };
  onOpen: (id: string) => void;
}

// 첫 화면 맨 위: 담아 둔 휴양림의 빈자리(검색 조건과 무관, 1박 예약가능 기준). 담은 곳이 없으면 아무것도 그리지 않는다
export function FavStrip({ status, favs, weekend: { from, to }, onOpen }: Props) {
  const start = isoOf(status.start);
  const rows = useMemo(
    () => favVacancies(status.forests, favs, [diffISO(start, from), diffISO(start, to)]),
    [status, favs, start, from, to],
  );
  if (!rows.length) return null;
  return (
    <section className="changes favstrip" aria-label="내 휴양림 빈자리">
      <h2><span className="favstrip-star" aria-hidden>★</span>내 휴양림 빈자리 <span>1박 예약가능 · 이 브라우저에 저장</span></h2>
      <div className="change-row">
        {rows.map((r) => (
          <button key={r.id} type="button" className="change-card" onClick={() => onOpen(r.id)}>
            <div className="t">{r.name}</div>
            {r.nearest === null ? <div className="m">지금 빈자리 없음</div> : (
              <>
                <div>가장 가까운 <span className="d">{fmtDate(addDaysISO(start, r.nearest))}</span></div>
                <div className="m">이번 주말 {r.weekend.toLocaleString()}객실 · 객실×날짜 {r.total.toLocaleString()}칸</div>
              </>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}
