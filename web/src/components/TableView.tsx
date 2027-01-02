import { Fragment, useState } from 'react';
import { addDaysISO, fmtDate, hasRoomCond, holidayName, isBigRoom, isoOf, isRestDay, kindName, RECENT_HOURS, SORTS, type Filters, type Forest, type ForestResult, type Fresh, type Kind, type Status } from '../lib/data';
import { Reviews } from './Reviews';
import { RateBars } from './Rate';
import { Price } from './Price';
import { hasUniqueData } from '../lib/forest-pages.mjs';
import { DATE_PREVIEW, previewRooms } from '../lib/rooms.mjs';

interface Props {
  results: ForestResult[];
  status: Status;
  filters: Filters;
  set: (p: Partial<Filters>) => void;
  onOpen: (id: string, toRooms?: Kind) => void;
  favs: Set<string>;
  toggleFav: (id: string) => void;
  fresh: { fresh: Fresh; latestAt: number } | null;
  onAlert: (f: Forest) => void;
}

const PAGE = 30; // 첫 화면 DOM을 가볍게(더 보기로 30곳씩 추가)

// 탭 줄의 정렬. 목록 머리의 열 정렬과 같은 filters.sort 를 쓴다
export function SortSelect({ sort, hasDist, set }: { sort: Filters['sort']; hasDist: boolean; set: Props['set'] }) {
  return (
    <label className="field sel sortsel">
      <span>정렬</span>
      <select value={sort === 'dist' && !hasDist ? 'date' : sort} onChange={(e) => set({ sort: e.target.value as Filters['sort'] })}>
        {SORTS.filter((o) => o.value !== 'dist' || hasDist).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function DateChips({ idx, start, max = 10, isNew }: { idx: number[]; start: string; max?: number; isNew?: (i: number) => boolean }) {
  const shown = idx.slice(0, max);
  return (
    <div className="dchips">
      {shown.map((i) => {
        const iso = addDaysISO(start, i);
        const rest = isRestDay(addDaysISO(iso, 1));
        return (
          <span key={i} className={`dchip${rest ? ' rest' : ''}${isNew?.(i) ? ' new' : ''}`} title={[holidayName(iso), isNew?.(i) ? '직전 수집 대비 새로 빈 자리' : ''].filter(Boolean).join(' · ') || undefined}>
            {fmtDate(iso)}{isNew?.(i) && <span className="sr-only"> (새로 빈 자리)</span>}
          </span>
        );
      })}
      {idx.length > max && <span className="dchip more">+{idx.length - max}</span>}
    </div>
  );
}

export function TableView({ results, status, filters, set, onOpen, favs, toggleFav, fresh, onAlert }: Props) {
  // 직전 수집 대비 새로 빈 자리(이번 수집에서 처음 예약가능으로 바뀐 객실·날짜)
  const newAt = (goodsId: string, i: number) => !!fresh && fresh.fresh.get(goodsId)?.get(i) === fresh.latestAt;
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [limit, setLimit] = useState(PAGE);
  const [showEmpty, setShowEmpty] = useState(false);
  const start = isoOf(status.start);
  const rows = showEmpty ? results : results.filter((r) => r.total > 0);
  const hasDist = rows.some((r) => r.dist != null);
  const byRoom = hasRoomCond(filters); // 요금이 평균이 아니라 조건에 맞는 객실 기준
  const emptyCount = results.length - results.filter((r) => r.total > 0).length;

  const sortBtn = (k: Filters['sort'], label: string) => (
    <button aria-pressed={filters.sort === k} onClick={() => set({ sort: k })}>{label}{filters.sort === k ? ' ↓' : ''}</button>
  );

  if (!rows.length) {
    return (
      <div className="panel empty">
        조건에 맞는 빈자리가 없습니다. 기간을 넓히거나 '대기 포함'을 켜 보세요.
      </div>
    );
  }

  return (
    <div className="panel">
      <div className="ftable-wrap">
      <table className="ftable">
        <thead>
          <tr>
            <th>{sortBtn('name', '휴양림')}</th>
            <th>{sortBtn('date', '가장 가까운 날짜')}</th>
            <th>{sortBtn('count', '빈자리')}</th>
            <th>{sortBtn('price', '주말 요금')}</th>
            <th>{sortBtn('popular', '예약률')}</th>
            <th>예약 가능 체크인 날짜</th>
            <th>{hasDist ? '내 위치에서' : <span className="sr-only">객실별 보기</span>}</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, limit).map((r) => {
            const f = r.forest;
            const dates = [...r.hitDates.keys()].sort((a, b) => a - b);
            const isOpen = open.has(f.id);
            const kinds = [...new Set(r.goods.map((g) => kindName(g.goods.kind)))];
            const newDates = new Set(r.goods.flatMap((g) => g.hits.filter((i) => newAt(g.goods.id, i))));
            const fav = favs.has(f.id);
            const rooms = isOpen && r.total > 0 ? previewRooms(r.goods) : null;
            return (
              <Fragment key={f.id}>
              <tr className={rooms ? 'has-rooms' : r.total ? '' : 'dim'}>
                <td style={{ minWidth: 200 }}>
                  <button className="fav" aria-pressed={fav} aria-label={`${f.name} 내 휴양림${fav ? '에서 빼기' : '에 추가'}`} title={fav ? '내 휴양림에서 빼기' : '내 휴양림에 추가(이 브라우저에 저장)'} onClick={() => toggleFav(f.id)}>
                    <span aria-hidden>{fav ? '★' : '☆'}</span>
                  </button>
                  {/* 상세 페이지가 있는 곳은 그리로(이슈 #58), 없는 곳은 팝업(이슈 #51) */}
                  {hasUniqueData(f)
                    ? <a className="fname" href={`/forest/${encodeURIComponent(f.id)}`}>{f.name}</a>
                    : <button className="fname" onClick={() => onOpen(f.id)}>{f.name}</button>}{' '}
                  <span className={`badge t-${f.type}`}>{f.type}</span>
                  {r.newNow > 0 && <span className="badge new" title="직전 수집 대비 새로 예약가능으로 바뀐 객실·날짜 수">NEW {r.newNow}</span>}
                  {r.fresh > r.newNow && <span className="badge fresh" title={`최근 ${RECENT_HOURS}시간 안에 취소 등으로 새로 빈 객실·날짜 수(지금도 비어 있음)`}>{RECENT_HOURS}h 새로 빈 {r.fresh}</span>}
                  <div className="fsub">{f.sidoName} · {f.sigungu}{kinds.length ? ` · ${kinds.join('/')}` : ''}</div>
                  <Reviews forest={f} />
                </td>
                <td className="c-first" data-label="가장 가까운 날" style={{ whiteSpace: 'nowrap' }}>
                  {r.total ? <b>{fmtDate(addDaysISO(start, r.first))}</b> : <span className="fsub">없음</span>}
                </td>
                <td className="c-count" data-label="빈 객실">
                  {/* 가장 가까운 날의 객실 수를 앞세운다. 합계는 객실×날짜 칸 수(이슈 #103) */}
                  <span className="num">{r.total ? r.hitDates.get(r.first) : 0}개</span>
                  <div className="fsub">객실×날짜 {r.total.toLocaleString()}칸</div>
                </td>
                <td className="c-price" data-label="요금">
                  {r.prices.length ? <Price prices={r.prices} /> : <span className="fsub">{byRoom && !r.total ? '맞는 빈 객실 없음' : '요금 정보 없음'}</span>}
                  {byRoom && r.prices.length > 0 && <div className="fsub price-note">조건에 맞는 객실</div>}
                </td>
                <td className="c-rate"><RateBars rate={r.rate} /></td>
                <td style={{ width: '46%' }}>
                  {r.total > 0 && <DateChips idx={dates} start={start} isNew={(i) => newDates.has(i)} />}
                </td>
                <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                  {r.dist != null && <div className="fsub">{r.dist.toFixed(0)}km</div>}
                  <div className="row-acts">
                    <button className="alert-btn row-alert" aria-label={`${f.name} 이 날짜 빈자리 알림 받기`} title="지금 고른 날짜·조건에 빈자리가 나면 이메일로 알려 드려요(예약 보장 아님)" onClick={() => onAlert(f)}>
                      <span aria-hidden>🔔</span> 빈자리 알림
                    </button>
                    <button className="expand preview" aria-label={`${f.name} 빠른 보기(객실 현황·지도)`} onClick={() => onOpen(f.id)}>빠른 보기</button>
                    {r.total > 0 && (
                      <button className="expand" aria-expanded={isOpen} aria-controls={isOpen ? `rooms-${f.id}` : undefined} aria-label={`${f.name} 객실별 날짜 ${isOpen ? '접기' : '보기'}`} onClick={() => setOpen((s) => { const n = new Set(s); n.has(f.id) ? n.delete(f.id) : n.add(f.id); return n; })}>
                        {isOpen ? '접기' : '객실별'}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
              {rooms && (
                <tr className="rooms-row" id={`rooms-${f.id}`}>
                  <td colSpan={7}>
                    <div className="gsub">
                      {rooms.shown.map((g) => (
                        <div className="grow" key={g.goods.id}>
                          <div className="gn">
                            <b>{g.goods.name}</b> {g.goods.cls}
                            {isBigRoom(g.goods, filters) && <span className="badge big-room" title="정원이 요청 인원의 2배 이상인 객실">큰 객실</span>}
                            <div className="fsub">{g.goods.cap ? `${g.goods.cap}인` : ''}{g.goods.area ? ` · ${g.goods.area}` : ''}</div>
                          </div>
                          <DateChips idx={g.hits} start={start} max={DATE_PREVIEW} isNew={(i) => newAt(g.goods.id, i)} />
                        </div>
                      ))}
                    </div>
                    {rooms.more > 0 && (
                      <button type="button" className="expand rooms-more" aria-label={`${f.name} 나머지 객실 ${rooms.more}개를 빠른 보기에서 보기`} onClick={() => onOpen(f.id, r.goods.every((g) => g.goods.kind === '02') ? '02' : '01')}>객실 {rooms.more}개 더 보기</button>
                    )}
                  </td>
                </tr>
              )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      </div>
      <div className="grid-tools">
        {rows.length > limit && <button className="btn" onClick={() => setLimit((l) => l + PAGE)}>더 보기 ({rows.length - limit}곳)</button>}
        <span className="sp" />
        {emptyCount > 0 && (
          <label><input type="checkbox" checked={showEmpty} onChange={(e) => setShowEmpty(e.target.checked)} /> 빈자리 없는 휴양림 {emptyCount}곳도 보기</label>
        )}
      </div>
    </div>
  );
}
