import { useMemo } from 'react';
import { diffISO, fmtDate, isoOf, statusLabel, type Change, type Meta, type Status } from '../lib/data';

interface Props {
  status: Status;
  changes: Change[];
  meta: Meta | null;
  onOpen: (id: string) => void;
  weekend: { from: string; to: string }; // 이번 주말 체크인 범위(필터의 '이번 주말'과 같은 값)
}

// 찾는 칸 위의 한 줄: 이번 주말에 자리가 있는 휴양림 수. 비공식 고지를 같이 둔다
export function WeekendHead({ status, weekend: { from, to }, cond, count, beyond }: Pick<Props, 'status' | 'weekend'> & { cond: string; count: number; beyond: string }) {
  const start = isoOf(status.start);
  const weekendForests = useMemo(() => {
    let weekendForests = 0;
    const iFrom = diffISO(start, from), iTo = diffISO(start, to);
    for (const f of status.forests) {
      let any = false;
      for (const g of f.goods) {
        if (g.s[iFrom] === 'A' || g.s[iTo] === 'A') any = true;
      }
      if (any) weekendForests++;
    }
    return weekendForests;
  }, [status, start, from, to]);

  return (
    <div className="hero">
      {/* 조건을 걸면 제목도 결과를 따른다(이슈 #103) */}
      <h2>{beyond ? beyond : cond ? <>{cond}: <b>{count}곳</b></> : weekendForests > 0 ? <>이번 주말 <b>{weekendForests}곳</b>에 빈자리가 있어요</> : '전국 휴양림 빈자리를 찾아보세요'}</h2>
      <p>{!cond && !beyond && weekendForests > 0 && <>{fmtDate(from, false)}{from === to ? '' : `~${fmtDate(to, false)}`} 체크인 · </>}비공식 안내, 예약은 숲나들e에서</p>
    </div>
  );
}

// '최근 새로 열린 자리' 카드 줄
export function Summary({ status, changes, onOpen }: Props) {
  const start = isoOf(status.start);
  const index = useMemo(() => {
    const m = new Map<string, { forest: string; goods: string; cls: string }>();
    for (const f of status.forests) for (const g of f.goods) m.set(g.id, { forest: f.name, goods: g.name, cls: g.cls });
    return m;
  }, [status]);

  const recent = changes
    .filter((c) => c.date >= start.replaceAll('-', '') && index.has(c.goods))
    .slice(0, 12);

  return (
    <>
      {recent.length > 0 && (
        <section className="changes" aria-label="최근 새로 열린 자리">
          <h2>최근 새로 열린 자리 <span>지난번 확인 뒤 예약할 수 있게 된 자리</span></h2>
          <div className="change-row">
            {recent.map((c) => {
              const g = index.get(c.goods)!;
              const iso = isoOf(c.date);
              return (
                <button key={c.goods + c.date + c.at} className="change-card" onClick={() => onOpen(c.forest)}>
                  <div className="t">{g.forest}{c.at === status.generatedAt && <span className="badge new">NEW</span>}</div>
                  <div className="m">{g.cls} {g.goods}</div>
                  <div><span className="d">{fmtDate(iso)}</span> <span className="m">{statusLabel(c.from)} → 예약가능</span></div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
