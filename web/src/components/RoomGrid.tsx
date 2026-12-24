// 빠른 보기의 객실 × 날짜 표와, 칸을 눌렀을 때 그 줄 아래에 뜨는 패널(이슈 #67)
import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  addDaysISO, cellClass, dow, DOW, FLAG_LABELS, fmtDate, fmtWon, holidayName, isWeekendStay, statusLabel, statusShort,
  type Forest, type Goods,
} from '../lib/data';
import { cellAria, cellKey, cellPanel, copyLine, moveCell, priceLine, roomName, statusName } from '../lib/cell.mjs';
import { reserveUrl } from '../lib/reserve.mjs';

export interface Cell { goods: string; i: number }

interface Props {
  forest: Forest;
  label: string;
  list: Goods[];
  cols: number[];
  start: string;
  matches: (g: Goods, i: number) => boolean;
  selected: Cell | null;
  onSelect: (c: Cell | null) => void;
  onAlert: () => void;
}

export function RoomGrid({ forest, label, list, cols, start, matches, selected, onSelect, onAlert }: Props) {
  // 표 하나에 Tab 정지점은 하나, 표 안은 방향키로 옮긴다
  const [active, setActive] = useState({ r: 0, c: 0 });
  const at = { r: Math.min(active.r, list.length - 1), c: Math.min(active.c, cols.length - 1) };
  const template = `200px repeat(${cols.length}, 32px)`;
  const width = 200 + cols.length * 32;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    if (!t.dataset.cell || e.altKey || e.ctrlKey || e.metaKey) return;
    const next = moveCell({ r: +t.dataset.r!, c: +t.dataset.c! }, e.key, list.length, cols.length);
    if (!next) return;
    e.preventDefault();
    const to = e.currentTarget.querySelector<HTMLElement>(`[data-r="${next.r}"][data-c="${next.c}"]`);
    to?.focus();
    // focus() 만으로는 붙어 있는 머리·객실 이름 뒤에 가려진 칸이 따라 나오지 않는다
    to?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  return (
    <div className="room-scroll">
      <div style={{ width }} role="grid" aria-label={`${label} 객실별 날짜 예약 상태. 방향키로 이동`} onKeyDown={onKeyDown}>
        <div className="ghead" role="row" style={{ gridTemplateColumns: template, width, position: 'static' }}>
          <div className="gname" role="columnheader">객실</div>
          {cols.map((i) => {
            const iso = addDaysISO(start, i);
            const wd = dow(iso);
            const hol = holidayName(iso);
            return (
              <div key={i} role="columnheader" className={`gcell${hol ? ' hol' : wd === 0 ? ' sun' : wd === 6 ? ' sat' : ''}`} title={hol}>
                <span>{i === cols[0] || iso.endsWith('-01') ? `${+iso.slice(5, 7)}/` : ''}{+iso.slice(8)}<br />{DOW[wd]}</span>
              </div>
            );
          })}
        </div>
        {list.map((g, r) => (
          <Fragment key={g.id}>
            <div className="grow-g" role="row" style={{ gridTemplateColumns: template, width }}>
              <div className="gname" role="rowheader" title={`${g.cls} ${g.name} · ${g.cap}인 · ${g.area}${g.pr ? ` · 평일 ${fmtWon(g.pr[0])} · 주말 ${fmtWon(g.pr[1])} · 성수기 ${fmtWon(g.pr[3])}` : ''} · ${g.flags.split('').map((c) => FLAG_LABELS[c]).join(', ')}`}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{g.name}</span>
                <span className="fsub">{g.cls} {g.cap ? `${g.cap}인` : ''}{g.pr ? ` · 주말 ${fmtWon(g.pr[1])}` : ''}</span>
              </div>
              {cols.map((i, c) => {
                const code = g.s[i] || '.';
                const iso = addDaysISO(start, i);
                const open = selected?.goods === g.id && selected.i === i;
                return (
                  <div key={i} role="gridcell">
                    <button
                      type="button"
                      className={`gcell ${cellClass(code)}${matches(g, i) ? ' s-hit' : ''}${open ? ' s-sel' : ''}`}
                      title={`${iso} ${statusLabel(code)}`}
                      aria-label={cellAria(roomName(g), iso, code)}
                      aria-expanded={open || undefined}
                      data-cell={cellKey({ goods: g.id, i })}
                      data-r={r}
                      data-c={c}
                      tabIndex={r === at.r && c === at.c ? 0 : -1}
                      onFocus={() => setActive({ r, c })}
                      onClick={() => { setActive({ r, c }); onSelect(open ? null : { goods: g.id, i }); }}
                    >
                      {statusShort(code)}
                    </button>
                  </div>
                );
              })}
            </div>
            {selected?.goods === g.id && cols.includes(selected.i) && (
              <div role="row">
                <div role="gridcell" aria-colspan={cols.length + 1} className="cell-panel-wrap">
                  <CellPanel key={cellKey(selected)} forest={forest} goods={g} iso={addDaysISO(start, selected.i)}
                    code={g.s[selected.i] || '.'} onClose={() => onSelect(null)} onAlert={onAlert} />
                </div>
              </div>
            )}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

function CellPanel({ forest, goods, iso, code, onClose, onAlert }: {
  forest: Forest; goods: Goods; iso: string; code: string; onClose: () => void; onAlert: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const lineEl = useRef<HTMLSpanElement>(null);
  const [copied, setCopied] = useState<'' | 'ok' | 'fail'>('');
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, []);
  const info = cellPanel(code);
  const line = copyLine(forest.name, roomName(goods), iso);
  const reserveHref = reserveUrl(forest.url);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(line);
      setCopied('ok');
    } catch {
      // 복사가 막힌 브라우저: 글을 선택해 두어 직접 복사할 수 있게
      if (lineEl.current) getSelection()?.selectAllChildren(lineEl.current);
      setCopied('fail');
    }
  };
  return (
    <div className="cell-panel" ref={box} role="region" aria-label={cellAria(roomName(goods), iso, code)}>
      <div className="cell-panel-hd">
        <div>
          <b>{roomName(goods)}</b> <span className="fsub">{goods.cap ? `정원 ${goods.cap}인` : ''}</span>
          <div>{fmtDate(iso)} · {statusName(code)}</div>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="칸 안내 닫기">✕</button>
      </div>
      {info.action === 'reserve' && (
        <>
          <div>1박 요금 {priceLine(goods.pr, isWeekendStay(iso), fmtWon)}</div>
          <div className="cell-copy">
            <span ref={lineEl}>{line}</span>
            <button type="button" className="btn" onClick={copy}>{copied === 'ok' ? '복사됨' : '복사'}</button>
          </div>
          <div role="status" className="fsub">{copied === 'fail' ? '자동 복사가 안 됩니다. 선택된 글을 직접 복사해 주세요.' : ''}</div>
        </>
      )}
      <p>{info.text}</p>
      {info.action === 'reserve' && (
        <a className="btn primary" href={reserveHref} target="_blank" rel="noreferrer" data-ga-item={forest.name}>숲나들e에서 예약하기 <small>(로그인 필요)</small> ↗</a>
      )}
      {info.action === 'alert' && (
        <>
          <p className="fsub">알림은 누른 객실·날짜 하나가 아니라, 이 휴양림에 지금 검색 조건(기간·인원·시설)을 적용해 신청됩니다.</p>
          <button type="button" className="btn alert" onClick={onAlert}><span aria-hidden>🔔</span> 이 휴양림 빈자리 알림</button>
        </>
      )}
    </div>
  );
}
