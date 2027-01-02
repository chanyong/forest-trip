import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  addDaysISO, cellClass, diffISO, dow, DOW, fmtWon, goodsPasses, holidayName, isoOf, statusLabel, statusShort,
  type Filters, type ForestResult, type Goods, type Status,
} from '../lib/data';
import { Price } from './Price';

interface Props {
  results: ForestResult[];
  status: Status;
  filters: Filters;
  onOpen: (id: string) => void;
}

type Row =
  | { t: 'f'; r: ForestResult; n: number }
  | { t: 'g'; r: ForestResult; g: Goods; hits: Set<number> };

// 모바일에서는 이름 열을 좁혀 날짜 칸이 더 보이게 한다
const NARROW = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 640px)').matches;
const NAME_W = NARROW ? 150 : 300;
const CELL_W = 34;
const ROW_H = 28;
const HEAD_H = NARROW ? ROW_H * 2 : ROW_H; // 휴대폰의 휴양림 줄은 이름 줄 + 요금·빈자리 수 줄


export function GridView({ results, status, filters, onOpen }: Props) {
  const start = isoOf(status.start);
  const [onlyHits, setOnlyHits] = useState(true);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const scroller = useRef<HTMLDivElement>(null);

  const lo = Math.max(0, diffISO(start, filters.from));
  const hi = Math.min(status.days - 1, diffISO(start, filters.to));
  const cols = useMemo(() => Array.from({ length: hi - lo + 1 }, (_, k) => lo + k), [lo, hi]);

  const rows = useMemo(() => {
    const out: Row[] = [];
    for (const r of results) {
      const hitMap = new Map(r.goods.map((g) => [g.goods.id, new Set(g.hits)]));
      const list = onlyHits
        ? r.goods.map((g) => g.goods)
        : r.forest.goods.filter((g) => goodsPasses(g, filters));
      if (!list.length) continue;
      out.push({ t: 'f', r, n: list.length });
      if (collapsed.has(r.forest.id)) continue;
      for (const g of list) out.push({ t: 'g', r, g, hits: hitMap.get(g.id) || new Set() });
    }
    return out;
  }, [results, onlyHits, collapsed, filters]);

  const v = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: (i) => (rows[i]?.t === 'f' ? HEAD_H : ROW_H),
    overscan: 12,
  });
  // 줄 높이가 두 가지라, 줄 구성이 바뀌면 위치를 다시 잰다
  useLayoutEffect(() => v.measure(), [v, rows]);

  // 아래로 내리면 휴양림 줄이 사라지므로, 붙어 있는 머리 칸에 지금 보는 휴양림 이름을 적는다(이슈 #103)
  const y = v.scrollOffset ?? 0;
  const topItem = y > 0 ? v.getVirtualItems().find((i) => i.end > y) : undefined;
  const topName = topItem ? rows[topItem.index]?.r.forest.name : '';

  const template = `${NAME_W}px repeat(${cols.length}, ${CELL_W}px)`;
  const width = NAME_W + cols.length * CELL_W;

  const toggle = (id: string) => setCollapsed((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allCollapsed = rows.length > 0 && rows.every((r) => r.t === 'f');

  const exportCSV = () => {
    const head = ['휴양림', '구분', '지역', '시설', '객실', '정원', '주말요금', ...cols.map((i) => addDaysISO(start, i))];
    const lines = [head];
    for (const r of results) {
      const list = onlyHits ? r.goods.map((g) => g.goods) : r.forest.goods.filter((g) => goodsPasses(g, filters));
      for (const g of list) {
        lines.push([r.forest.name, r.forest.type, `${r.forest.sidoName} ${r.forest.sigungu}`, g.cls, g.name, String(g.cap), String(g.pr?.[1] ?? ''),
          ...cols.map((i) => statusLabel(g.s[i] || '.'))]);
      }
    }
    const csv = '﻿' + lines.map((l) => l.map((c) => `"${c.replaceAll('"', '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `숲가자_${addDaysISO(start, lo)}_${addDaysISO(start, hi)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="panel">
      <div className="grid-tools">
        <label><input type="checkbox" checked={onlyHits} onChange={(e) => setOnlyHits(e.target.checked)} /> 빈자리 있는 객실만</label>
        <button className="chip ghost" onClick={() => setCollapsed(allCollapsed ? new Set() : new Set(results.map((r) => r.forest.id)))}>
          {allCollapsed ? '모두 펼치기' : '모두 접기'}
        </button>
        <span className="legend-s">
          <span><b className="s-A">예</b>예약가능</span>
          <span><b className="s-W">대1</b>대기</span>
          <span><b className="s-F">완</b>완료</span>
          <span><b className="s-C">휴</b>휴무</span>
          <span><b className="s-R">공</b>공사·점검</span>
          <span><b className="s-P">추</b>추첨·우선예약</span>
          <span><b className="s-A s-hit" />조건 충족 체크인</span>
        </span>
        <span className="sp" />
        <button className="btn" onClick={exportCSV}>CSV 내보내기</button>
      </div>
      {rows.length === 0 ? (
        <div className="empty">조건에 맞는 객실이 없습니다.</div>
      ) : (
        <div className="gscroll" ref={scroller}>
          <div style={{ width }}>
            <div className="ghead" style={{ gridTemplateColumns: template, width }}>
              <div className={`gname${topName ? ' now' : ''}`}>{topName || '휴양림 / 객실'}</div>
              {cols.map((i) => {
                const iso = addDaysISO(start, i);
                const wd = dow(iso);
                const hol = holidayName(iso);
                const showMonth = i === lo || iso.endsWith('-01');
                return (
                  <div key={i} className={`gcell${hol ? ' hol' : wd === 0 ? ' sun' : wd === 6 ? ' sat' : ''}`} title={hol || undefined}>
                    <span>{showMonth ? `${+iso.slice(5, 7)}/` : ''}{+iso.slice(8)}<br />{DOW[wd]}</span>
                  </div>
                );
              })}
            </div>
            <div className="gtable" style={{ height: v.getTotalSize(), width }}>
              {v.getVirtualItems().map((vi) => {
                const row = rows[vi.index];
                const style = { position: 'absolute' as const, top: 0, left: 0, width, transform: `translateY(${vi.start}px)`, gridTemplateColumns: template };
                if (row.t === 'f') {
                  const f = row.r.forest;
                  const name = (
                    <>
                      <button onClick={() => toggle(f.id)} aria-label="접기/펼치기">{collapsed.has(f.id) ? '▸' : '▾'}</button>
                      <button onClick={() => onOpen(f.id)}>{f.name}</button>
                    </>
                  );
                  return (
                    <div key={'f' + f.id} className="grow-f" style={style}>
                      {NARROW && <div className="gtitle"><div className="gname forest" title={f.name}>{name}</div></div>}
                      <div className="gname forest" title={f.name}>
                        {!NARROW && name}
                        <span className="fsub">{row.n}</span>
                        <Price prices={row.r.prices} />
                      </div>
                      {cols.map((i) => {
                        const n = row.r.hitDates.get(i);
                        return <div key={i} className={`gcell${n ? ' s-A fcount' : ''}`}>{n || ''}</div>;
                      })}
                    </div>
                  );
                }
                const g = row.g;
                return (
                  <div key={g.id} className="grow-g" style={style}>
                    <div className="gname" title={`${g.cls} ${g.name} ${g.cap}인 ${g.area}${g.pr ? ` · 주말 ${fmtWon(g.pr[1])}` : ''}`}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{g.name}</span>
                      <span className="fsub">{g.cls}{g.cap ? ` ${g.cap}인` : ''}</span>
                    </div>
                    {cols.map((i) => {
                      const c = g.s[i] || '.';
                      return (
                        <div key={i} className={`gcell ${cellClass(c)}${row.hits.has(i) ? ' s-hit' : ''}`} title={`${addDaysISO(start, i)} ${statusLabel(c)}`}>
                          {statusShort(c)}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
