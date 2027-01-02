import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { addDaysISO, FLAG_LABELS, RATE_CONDS, SIDOS, type Filters, type Kind } from '../lib/data';
import { Caret, MultiSelect, Select } from './Dropdown';
import { anyConditionOn, hiddenOnCount, weekendRange } from '../lib/quick.mjs';

interface Props {
  filters: Filters;
  base: Filters;
  set: (p: Partial<Filters>) => void;
  reset: () => void;
  favCount: number;
  quick?: ReactNode; // 빠른 조건. 넓은 화면에서만 첫 줄 끝에 넣는다(App)
}

const TYPES = ['국립', '공립', '사립'].map((t) => ({ value: t, label: t }));
const KINDS: { value: Kind; label: string }[] = [{ value: '01', label: '숙소' }, { value: '02', label: '야영장' }];
const FLAGS = ['d', 'a', 'e', 'h'].map((k) => ({ value: k, label: FLAG_LABELS[k] }));
// 고른 값은 줄인 이름으로 적는다(첫 줄 칸이 좁아 '서울/인…'으로 잘렸다, 이슈 #103)
const SIDO_SHORT: Record<string, string> = { '1': '수도권', '4': '충남', '6': '전남', '7': '경북', '8': '경남' };
const SIDO_OPTS = SIDOS.map((s) => ({ value: s.code, label: s.name, short: SIDO_SHORT[s.code] }));
// 값은 '하한-상한'(상한 0 = 이상). 범위를 먼저, 그다음 'N인 이상'
const atLeast = (n: number) => ({ value: `${n}-0`, label: `${n}인 이상` });
const PEOPLE = [
  { value: '0-0', label: '제한 없음' },
  { value: '2-3', label: '2~3인' },
  { value: '4-6', label: '4~6인' },
  atLeast(7),
  ...[2, 3, 4, 5, 6, 8, 10, 12].map(atLeast),
];
const NIGHTS = [1, 2, 3].map((n) => ({ value: n, label: `${n}박` }));

// 휴대폰에서는 인원·검색도 '더보기' 안에 둔다(CSS의 640px과 같은 기준)
const NARROW = '(max-width: 640px)';
const subscribeNarrow = (fn: () => void) => {
  const m = matchMedia(NARROW);
  m.addEventListener('change', fn);
  return () => m.removeEventListener('change', fn);
};

export function FilterBar({ filters: f, base, set, reset, favCount, quick: quickRow }: Props) {
  const [more, setMore] = useState(false);
  const moreBtn = useRef<HTMLButtonElement>(null);
  const narrow = useSyncExternalStore(subscribeNarrow, () => matchMedia(NARROW).matches);
  const min = base.from;
  const max = base.to;
  const clamp = (d: string) => (d < min ? min : d > max ? max : d);

  // 빠른 기간: 이번 주말, 다음 주말, 2주, 전체
  const quick = [
    { value: 'all', label: '전체 기간', from: min, to: max, weekend: false },
    { value: 'w0', label: '이번 주말', ...weekendRange(min, max, 0), weekend: true },
    { value: 'w1', label: '다음 주말', ...weekendRange(min, max, 1), weekend: true },
    { value: '2w', label: '앞으로 2주', from: min, to: addDaysISO(min, 13), weekend: false },
    { value: '4w', label: '앞으로 4주', from: min, to: addDaysISO(min, 27), weekend: false },
  ].map((q) => ({ ...q, from: clamp(q.from), to: clamp(q.to) }));
  const period = quick.find((q) => q.from === f.from && q.to === f.to)?.value ?? 'custom';
  const periodOpts = [...quick, ...(period === 'custom' ? [{ value: 'custom', label: '직접 선택' }] : [])];

  // 주소로 들어온 목록 밖의 값도 그대로 보여 준다
  const people = `${f.people}-${f.pmax}`;
  const peopleOpts = PEOPLE.some((o) => o.value === people)
    ? PEOPLE
    : [...PEOPLE, { value: people, label: f.pmax ? `${f.people || 1}~${f.pmax}인` : `${f.people}인 이상` }];

  const on = hiddenOnCount(f, narrow);

  // 위에 붙었을 때만 그림자: 막대 바로 앞의 1px 표식이 화면 위로 나가면 붙은 것이다
  const mark = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(mark.current!);
    return () => io.disconnect();
  }, []);

  const peopleField = (
    <Select id="f-people" label="인원" value={people} options={peopleOpts}
      onChange={(v) => { const [n, max] = v.split('-').map(Number); set({ people: n, pmax: max }); }} />
  );
  const weRateField = (
    <Select id="f-we" label="주말예약률" value={f.weRate} options={RATE_CONDS} onChange={(v) => set({ weRate: v })} />
  );
  const searchField = (
    <div className="field search">
      <label htmlFor="f-q">검색</label>
      <input id="f-q" type="search" placeholder="이름·시군" aria-label="휴양림 또는 시군 이름 검색" value={f.q} onChange={(e) => set({ q: e.target.value })} />
    </div>
  );

  return (
    <>
    <div ref={mark} className="filters-mark" aria-hidden />
    <section className={`filters${more ? ' more' : ''}${stuck ? ' stuck' : ''}`} aria-label="검색 조건">
      <div className="frow">
        <MultiSelect label="지역" options={SIDO_OPTS} value={f.sidos} onChange={(v) => set({ sidos: v })} allLabel="전국" many={(n) => `${n}곳`} />
        <div className="field date">
          <label htmlFor="f-from">체크인</label>
          <input id="f-from" type="date" min={min} max={max} value={f.from}
            onChange={(e) => e.target.value && set({ from: clamp(e.target.value), to: f.to < e.target.value ? clamp(e.target.value) : f.to })} />
          <span aria-hidden>~</span>
          <input aria-label="체크인 기간 끝" type="date" min={f.from} max={max} value={f.to}
            onChange={(e) => e.target.value && set({ to: clamp(e.target.value) })} />
        </div>
        {!narrow && peopleField}
        {!narrow && searchField}
        {!narrow && weRateField}
        <button type="button" ref={moreBtn} className={`chip more-btn${on ? ' on' : ''}`} aria-expanded={more} aria-controls="f-more" onClick={() => setMore((m) => !m)}>
          <svg className="more-ico" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
            <path d="M2 4.5h6M12 4.5h2M2 11.5h2M8 11.5h6" /><circle cx="10" cy="4.5" r="2" /><circle cx="6" cy="11.5" r="2" />
          </svg>
          {narrow ? '인원·시설·검색 더보기' : '조건 더보기'}
          {on > 0 && <span className="more-n">{on}<span className="sr-only">개 켜짐</span></span>}
          <Caret />
        </button>
        {anyConditionOn(f, base) && (
          <button type="button" className="chip ghost reset" onClick={() => { reset(); moreBtn.current?.focus(); }}><span aria-hidden>⟳</span> 초기화</button>
        )}
        {quickRow}
      </div>
      <div className="frow frow-extra" id="f-more" hidden={!more}>
        {narrow && peopleField}
        {narrow && searchField}
        <Select id="f-period" label="기간" value={period} options={periodOpts}
          onChange={(v) => { const q = quick.find((x) => x.value === v); if (q) set({ from: q.from, to: q.to, weekend: q.weekend }); }} />
        <Select id="f-nights" label="숙박" value={f.nights} options={NIGHTS} onChange={(n) => set({ nights: n })} />
        <button type="button" className="chip" aria-pressed={f.weekend} onClick={() => set({ weekend: !f.weekend })}
          title="체크인 다음 날이 토·일·공휴일인 숙박만">
          주말·연휴만
        </button>
        <button type="button" className="chip" aria-pressed={f.wait} onClick={() => set({ wait: !f.wait })} title="대기 신청 가능한 날짜 포함">
          대기 포함
        </button>
        <button type="button" className="chip" aria-pressed={f.mine} onClick={() => set({ mine: !f.mine })}
          title="☆로 저장한 휴양림만 보기(이 브라우저에 저장)">
          <span aria-hidden>{f.mine ? '★' : '☆'}</span> 내 휴양림{favCount ? ` ${favCount}` : ''}
        </button>
        <MultiSelect label="운영" options={TYPES} value={f.types} onChange={(v) => set({ types: v })} />
        <MultiSelect label="시설" options={KINDS} value={f.kinds} onChange={(v) => set({ kinds: v })} />
        <MultiSelect label="편의" options={FLAGS} value={f.flags} onChange={(v) => set({ flags: v })} allLabel="상관없음" />
        {narrow && weRateField}
        <Select id="f-wd" label="평일예약률" value={f.wdRate} options={RATE_CONDS} onChange={(v) => set({ wdRate: v })} />
      </div>
    </section>
    </>
  );
}
