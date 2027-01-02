import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { maplibregl, MAP_STYLE } from '../lib/maplibre';
import {
  addDaysISO, dow, DOW, fmtWon, goodsPasses, isoOf, isOpen, isWeekendStay, kindName,
  naverPlaceUrl, rateOf, weekendPriceOf, type Filters, type Forest, type Kind, type Status,
} from '../lib/data';
import { policyInfo } from '../lib/policy.mjs';
import { hasUniqueData } from '../lib/forest-pages.mjs';
import { homepageUrl, reserveUrl } from '../lib/reserve.mjs';
import { cellKey, LEGEND } from '../lib/cell.mjs';
import { hasFeedback, openFeedback } from '../lib/feedback';
import { RoomGrid, type Cell } from './RoomGrid';
import { CAMP_NOTE, noCampBooking } from '../lib/rooms.mjs';
import { Reviews } from './Reviews';
import { RateBars } from './Rate';

interface Props {
  forest: Forest;
  status: Status;
  filters: Filters;
  onClose: () => void;
  fav: boolean;
  toggleFav: () => void;
  onAlert: () => void;
  toRooms?: Kind; // 열자마자 그 시설의 객실 표 자리를 보여 준다
}

const fmtMD = (iso: string) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}(${DOW[dow(iso)]})`;

export function ForestDrawer({ forest: f, status, filters, onClose, fav, toggleFav, onAlert, toRooms }: Props) {
  const [viewedAt] = useState(() => new Date().toISOString()); // 지난 오픈 시각은 다음 회차로(이슈 #87)
  const policy = useMemo(() => policyInfo(f.policy, status.generatedAt, viewedAt), [f, status.generatedAt, viewedAt]);
  const start = isoOf(status.start);
  const mapBox = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const reserveHref = reserveUrl(f.url);
  const homeHref = homepageUrl(f.url);
  const [selected, setSelected] = useState<Cell | null>(null); // 눌러서 패널을 연 칸
  const [noFeedback, setNoFeedback] = useState(false);

  // 패널을 닫으면 초점을 그 칸으로 돌려준다
  const select = useCallback((c: Cell | null) => {
    if (!c && selected) panel.current?.querySelector<HTMLElement>(`[data-cell="${cellKey(selected)}"]`)?.focus();
    setSelected(c);
  }, [selected]);

  const report = () => {
    if (!hasFeedback()) { setNoFeedback(true); return; }
    onClose();
    // 팝업이 닫히고(뒤로가기 처리) 초점이 돌아간 뒤에 연다
    const open = (left: number) => setTimeout(() => (document.querySelector('.drawer') && left > 0 ? open(left - 1) : openFeedback()), 100);
    open(20);
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selected) select(null); else onClose();
        return;
      }
      // 초점이 팝업 안에서만 돌도록 가둔다
      if (e.key !== 'Tab' || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), select, input, [tabindex]:not([tabindex="-1"])')]
        .filter((el) => el.offsetParent !== null && el.tabIndex >= 0);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      const inside = panel.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
    };
    addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose, selected, select]);

  // 방향키·패널로 화면이 따라갈 때 위에 붙어 있는 머리 부분에 가려지지 않게
  useEffect(() => {
    const hd = panel.current?.querySelector<HTMLElement>('.drawer-hd');
    if (panel.current && hd) panel.current.style.scrollPaddingTop = `${hd.offsetHeight}px`;
  }, [f]);

  // 위의 머리 부분 여백(scrollPaddingTop)을 잡은 뒤에 옮긴다. 초점은 닫기 단추에 그대로 둔다
  useEffect(() => {
    if (toRooms) panel.current?.querySelector(toRooms === '02' ? '[data-kind="02"]' : '.legend')?.scrollIntoView({ block: 'start' });
  }, [f, toRooms]);

  useEffect(() => {
    if (!mapBox.current || f.lat == null || f.lng == null) return;
    const m = new maplibregl.Map({
      container: mapBox.current, style: MAP_STYLE,
      center: [f.lng, f.lat], zoom: 10, attributionControl: { compact: true },
    });
    new maplibregl.Marker({ color: '#1f5f3f' }).setLngLat([f.lng, f.lat]).addTo(m);
    return () => m.remove();
  }, [f]);

  // 데이터가 있는 마지막 날짜까지만 표시
  const lastIdx = useMemo(() => {
    let last = 0;
    for (const g of f.goods) for (let i = g.s.length - 1; i > last; i--) if (g.s[i] !== '.') { last = i; break; }
    return last;
  }, [f]);
  const firstIdx = useMemo(() => {
    let first = lastIdx;
    for (const g of f.goods) for (let i = 0; i < first; i++) if (g.s[i] !== '.') { first = i; break; }
    return first;
  }, [f, lastIdx]);
  const cols = Array.from({ length: lastIdx - firstIdx + 1 }, (_, k) => firstIdx + k);

  const noRooms = f.goods.length === 0; // 객실을 모으지 못한 곳(이슈 #103)
  const kinds = [...new Set(f.goods.map((g) => g.kind))].sort();
  // 가장 가까운 빈 날과 그날 객실 수(목록의 '빈 객실'과 같은 말, 이슈 #103)
  const firstOpen = Math.min(...f.goods.map((g) => g.s.indexOf('A')).filter((i) => i >= 0));
  const nearest = Number.isFinite(firstOpen) ? `${fmtMD(addDaysISO(start, firstOpen))} 빈 객실 ${f.goods.filter((g) => g.s[firstOpen] === 'A').length}개` : '예약가능한 날 없음';
  const matches = (g: Forest['goods'][number], i: number) => {
    if (!goodsPasses(g, filters)) return false;
    if (filters.weekend && !isWeekendStay(addDaysISO(start, i))) return false;
    for (let k = 0; k < filters.nights; k++) if (!isOpen(g.s[i + k], filters.wait)) return false;
    return true;
  };

  return (
    <div className="overlay" onClick={onClose}>
      <aside className="drawer" ref={panel} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <div className="drawer-hd">
          <div style={{ flex: 1 }}>
            <h2 id="drawer-title">{f.name} <span className={`badge t-${f.type}`}>{f.type}</span></h2>
            <Reviews forest={f} />
            {kinds.map((k) => {
              const price = weekendPriceOf(f, [k]);
              return (
                <div key={k} className="drawer-rate">
                  <span className="fsub">{kindName(k)} 예약률</span><RateBars rate={rateOf(f, [k])} showKind={false} />
                  {price != null && <span className="gprice" title="요금표가 있는 객실의 주말 1박 평균(비수기 주말 기준)">주말 평균 {fmtWon(price)}</span>}
                </div>
              );
            })}
            <div className="fsub">{f.addr || `${f.sidoName} · ${f.sigungu}`}</div>
            <div className="fsub">
              {noRooms ? '' : `객실·사이트 ${f.goods.length}개 · ${nearest}`}
              {f.checkin ? `${noRooms ? '' : ' · '}입실 ${f.checkin}` : ''}{f.checkout ? ` · 퇴실 ${f.checkout}` : ''}
              {f.tel ? <> · <a href={`tel:${f.tel}`}>{f.tel}</a></> : null}
            </div>
          </div>
          <button className="icon-btn fav-lg" onClick={toggleFav} aria-pressed={fav} aria-label={fav ? '내 휴양림에서 빼기' : '내 휴양림에 추가'} title={fav ? '내 휴양림에서 빼기' : '내 휴양림에 추가(이 브라우저에 저장)'}><span aria-hidden>{fav ? '★' : '☆'}</span></button>
          <button className="icon-btn" onClick={onClose} aria-label="닫기" autoFocus>✕</button>
        </div>
        <div className="drawer-bd">
          {noRooms && <p className="hint">객실 정보를 가져오지 못했어요(운영을 쉬는 중일 수 있어요). 숲나들e에서 확인해 주세요.</p>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <a className="btn primary" href={reserveHref} target="_blank" rel="noreferrer" data-ga-item={f.name}>숲나들e에서 {noRooms ? '확인하기' : '예약하기'} <small>(로그인 필요)</small> ↗</a>
            {homeHref && <a className="btn" href={homeHref} target="_blank" rel="noreferrer">휴양림 홈페이지 ↗</a>}
            <a className="btn" href={naverPlaceUrl(f)} target="_blank" rel="noreferrer">네이버 리뷰·지도 ↗</a>
            <a className="btn" href={`https://map.kakao.com/?q=${encodeURIComponent(f.name)}`} target="_blank" rel="noreferrer">카카오맵</a>
            {!noRooms && <button className="btn alert" onClick={onAlert}><span aria-hidden>🔔</span> 이 휴양림 빈자리 알림</button>}
            {/* 고유 데이터가 없는 휴양림은 정적 페이지가 없다(이슈 #51) */}
            {hasUniqueData(f) && <a className="btn" href={`/forest/${encodeURIComponent(f.id)}`}>휴양림 페이지</a>}
          </div>
          {policy && !noRooms && (
            <div className="policy">
              <b>예약 오픈</b> {policy.lastDay && <>지금은 {fmtMD(policy.lastDay)} 체크인까지 예약을 받습니다. </>}
              {policy.rule}{policy.next && <> <b>{policy.next}</b>.</>}
              <span className="fsub"> 숲나들e 예약정책 기준 · 추첨·우선예약 기간은 숲나들e 공지 확인</span>
            </div>
          )}
          {f.lat != null && <div className="minimap" ref={mapBox} />}
          {!noRooms && <ul className="legend" aria-label="칸 글자의 뜻">
            {LEGEND.map((x) => <li key={x.code}><b>{x.short}</b> {x.label}{x.code === '1' ? '(숫자는 대기 순번)' : ''}</li>)}
          </ul>}
          {kinds.map((k) => {
            const list = f.goods.filter((g) => g.kind === k);
            return (
              <section key={k} className="panel" data-kind={k}>
                <div className="grid-tools"><b style={{ color: 'var(--ink)' }}>{kindName(k)}</b> {list.length}개 · 테두리 = 현재 검색 조건 충족</div>
                {k === '02' && noCampBooking(f) && <p className="hint" style={{ margin: '0 14px 8px' }}>{CAMP_NOTE}</p>}
                <RoomGrid forest={f} label={kindName(k)} list={list} cols={cols} start={start} matches={matches}
                  selected={selected} onSelect={select} onAlert={onAlert} />
              </section>
            );
          })}
          {!noRooms && <p className="fsub">
            객실별 정원·면적·편의시설은 숲나들e 공개 정보 기준입니다. 반려견 동반은 반려견 표시 객실만 가능합니다.
          </p>}
          <div>
            <button type="button" className="link-btn" onClick={report}>이 정보가 실제와 다른가요?</button>
            <span role="status" className="fsub">{noFeedback ? ' 의견 창을 불러오지 못했습니다. 잠시 후 다시 눌러 주세요.' : ''}</span>
          </div>
        </div>
      </aside>
    </div>
  );
}
