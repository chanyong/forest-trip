import { useEffect, useMemo, useRef } from 'react';
import { maplibregl, MAP_STYLE } from '../lib/maplibre';
import {
  addDaysISO, cellClass, dow, DOW, FLAG_LABELS, fmtWon, goodsPasses, holidayName, isoOf, isOpen, isWeekendStay, kindName,
  naverPlaceUrl, rateOf, RESERVE_URL, statusLabel, statusShort, weekendPriceOf, type Filters, type Forest, type Status,
} from '../lib/data';
import { policyInfo } from '../lib/policy.mjs';
import { hasUniqueData } from '../lib/forest-pages.mjs';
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
}

const fmtMD = (iso: string) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}(${DOW[dow(iso)]})`;

export function ForestDrawer({ forest: f, status, filters, onClose, fav, toggleFav, onAlert }: Props) {
  const policy = useMemo(() => policyInfo(f.policy, status.generatedAt), [f, status.generatedAt]);
  const start = isoOf(status.start);
  const mapBox = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return; }
      // 초점이 팝업 안에서만 돌도록 가둔다
      if (e.key !== 'Tab' || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), select, input, [tabindex]:not([tabindex="-1"])')]
        .filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      const inside = panel.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
    };
    addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose]);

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
  const template = `200px repeat(${cols.length}, 32px)`;
  const width = 200 + cols.length * 32;

  const kinds = [...new Set(f.goods.map((g) => g.kind))].sort();
  const openCount = f.goods.reduce((n, g) => n + [...g.s].filter((c) => c === 'A').length, 0);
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
                  <span className="fsub">{kindName(k)} 예약률</span><RateBars rate={rateOf(f, [k])} />
                  {price != null && <span className="gprice" title="요금표가 있는 객실의 주말 1박 평균(비수기 주말 기준)">주말 평균 {fmtWon(price)}</span>}
                </div>
              );
            })}
            <div className="fsub">{f.addr || `${f.sidoName} · ${f.sigungu}`}</div>
            <div className="fsub">
              객실·사이트 {f.goods.length}개 · 예약가능 {openCount}건
              {f.checkin ? ` · 입실 ${f.checkin}` : ''}{f.checkout ? ` · 퇴실 ${f.checkout}` : ''}
              {f.tel ? <> · <a href={`tel:${f.tel}`}>{f.tel}</a></> : null}
            </div>
          </div>
          <button className="icon-btn fav-lg" onClick={toggleFav} aria-pressed={fav} aria-label={fav ? '내 휴양림에서 빼기' : '내 휴양림에 추가'} title={fav ? '내 휴양림에서 빼기' : '내 휴양림에 추가(이 브라우저에 저장)'}><span aria-hidden>{fav ? '★' : '☆'}</span></button>
          <button className="icon-btn" onClick={onClose} aria-label="닫기" autoFocus>✕</button>
        </div>
        <div className="drawer-bd">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <a className="btn primary" href={RESERVE_URL} target="_blank" rel="noreferrer" data-ga-item={f.name}>숲나들e에서 예약하기 <small>(로그인 필요)</small> ↗</a>
            {f.url && <a className="btn" href={f.url} target="_blank" rel="noreferrer">휴양림 홈페이지 ↗</a>}
            <a className="btn" href={naverPlaceUrl(f)} target="_blank" rel="noreferrer">네이버 리뷰·지도 ↗</a>
            <a className="btn" href={`https://map.kakao.com/?q=${encodeURIComponent(f.name)}`} target="_blank" rel="noreferrer">카카오맵</a>
            <button className="btn alert" onClick={onAlert}><span aria-hidden>🔔</span> 이 휴양림 빈자리 알림</button>
            {/* 고유 데이터가 없는 휴양림은 정적 페이지가 없다(이슈 #51) */}
            {hasUniqueData(f) && <a className="btn" href={`/forest/${encodeURIComponent(f.id)}`}>휴양림 페이지</a>}
          </div>
          {policy && (
            <div className="policy">
              <b>예약 오픈</b> {policy.lastDay && <>지금은 {fmtMD(policy.lastDay)} 체크인까지 예약을 받습니다. </>}
              {policy.rule}{policy.next && <> <b>{policy.next}</b>.</>}
              <span className="fsub"> 숲나들e 예약정책 기준 · 추첨·우선예약 기간은 숲나들e 공지 확인</span>
            </div>
          )}
          {f.lat != null && <div className="minimap" ref={mapBox} />}
          {kinds.map((k) => {
            const list = f.goods.filter((g) => g.kind === k);
            return (
              <section key={k} className="panel">
                <div className="grid-tools"><b style={{ color: 'var(--ink)' }}>{kindName(k)}</b> {list.length}개 · 테두리 = 현재 검색 조건 충족</div>
                <div style={{ overflowX: 'auto' }}>
                  <div style={{ width }}>
                    <div className="ghead" style={{ gridTemplateColumns: template, width, position: 'static' }}>
                      <div className="gname">객실</div>
                      {cols.map((i) => {
                        const iso = addDaysISO(start, i);
                        const wd = dow(iso);
                        const hol = holidayName(iso);
                        return (
                          <div key={i} className={`gcell${hol ? ' hol' : wd === 0 ? ' sun' : wd === 6 ? ' sat' : ''}`} title={hol}>
                            <span>{i === firstIdx || iso.endsWith('-01') ? `${+iso.slice(5, 7)}/` : ''}{+iso.slice(8)}<br />{DOW[wd]}</span>
                          </div>
                        );
                      })}
                    </div>
                    {list.map((g) => (
                      <div key={g.id} className="grow-g" style={{ gridTemplateColumns: template, width }}>
                        <div className="gname" title={`${g.cls} ${g.name} · ${g.cap}인 · ${g.area}${g.pr ? ` · 평일 ${fmtWon(g.pr[0])} · 주말 ${fmtWon(g.pr[1])} · 성수기 ${fmtWon(g.pr[3])}` : ''} · ${g.flags.split('').map((c) => FLAG_LABELS[c]).join(', ')}`}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{g.name}</span>
                          <span className="fsub">{g.cls} {g.cap ? `${g.cap}인` : ''}{g.pr ? ` · 주말 ${fmtWon(g.pr[1])}` : ''}</span>
                        </div>
                        {cols.map((i) => {
                          const c = g.s[i] || '.';
                          return (
                            <div key={i} className={`gcell ${cellClass(c)}${matches(g, i) ? ' s-hit' : ''}`} title={`${addDaysISO(start, i)} ${statusLabel(c)}`}>
                              {statusShort(c)}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );
          })}
          <p className="fsub">
            객실별 정원·면적·편의시설은 숲나들e 공개 정보 기준입니다. 반려견 동반은 반려견 표시 객실만 가능합니다.
          </p>
        </div>
      </aside>
    </div>
  );
}
