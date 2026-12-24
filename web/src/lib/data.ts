// 수집 데이터 타입, 날짜 유틸, 필터 계산
import holidays from './holidays.json';
export type Kind = '01' | '02'; // 01 숙소, 02 야영장

export interface Goods {
  id: string;
  kind: Kind;
  cls: string;
  name: string;
  cap: number;
  area: string;
  flags: string; // a 에어컨, d 반려견, e 전기, w 온수, h 장애인, v 바우처
  maxNights: number | null;
  pr?: [number, number, number, number]; // 1박 요금(원): 비수기 평일·주말, 성수기 평일·주말
  s: string; // 날짜당 1글자: A 가능, 1~9 대기, F 완료, C 휴무, R 공사, P 추첨·우선예약, . 정보 없음
}

export interface Forest {
  id: string;
  name: string;
  type: '국립' | '공립' | '사립' | string;
  sido: string;
  sidoName: string;
  sigungu: string;
  lat: number | null;
  lng: number | null;
  addr?: string | null;
  tel?: string | null;
  url?: string | null;
  checkin?: string | null;
  checkout?: string | null;
  naver?: { id: string; v: number; b: number; s: number | null } | null; // 네이버 방문자·블로그 리뷰 수, 별점
  booking?: Partial<Record<Kind, { we: [number, number]; wd: [number, number] }>>; // 시설별 주말·평일 [예약된 날, 예약 받는 날]
  policy?: { cycle?: string; day?: string | null; time?: string | null; weeks?: number | null; lastDay?: string | null } | null; // 숲나들e 예약 오픈 정책
  goods: Goods[];
}

export interface Status {
  generatedAt: string;
  start: string; // YYYYMMDD
  days: number;
  forests: Forest[];
}

export interface Change {
  at: string;
  forest: string;
  goods: string;
  date: string;
  from: string;
}

export interface Meta {
  generatedAt: string;
  durationSec: number;
  ok: number;
  fail: number;
  totals: { forests: number; goods: number; available: number };
}

export const SIDOS: { code: string; name: string }[] = [
  { code: '1', name: '서울/인천/경기' },
  { code: '2', name: '강원' },
  { code: '3', name: '충북' },
  { code: '4', name: '대전/충남' },
  { code: '5', name: '전북' },
  { code: '6', name: '전남/광주' },
  { code: '7', name: '대구/경북' },
  { code: '8', name: '부산/경남' },
  { code: '9', name: '제주' },
];

export const FLAG_LABELS: Record<string, string> = {
  a: '에어컨', d: '반려견', e: '전기', w: '온수', h: '장애인시설', v: '바우처',
};

// ---- 날짜 ----
// 모든 날짜는 KST 기준 'YYYY-MM-DD' 문자열로 다룬다.
export const isoOf = (ymd: string) => `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
const toUTC = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
export const addDaysISO = (iso: string, n: number) => new Date(toUTC(iso) + n * 864e5).toISOString().slice(0, 10);
export const diffISO = (a: string, b: string) => Math.round((toUTC(b) - toUTC(a)) / 864e5);
export const dow = (iso: string) => new Date(toUTC(iso)).getUTCDay();
export const DOW = ['일', '월', '화', '수', '목', '금', '토'];
export const todayKST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

// 공휴일(대체공휴일 포함). 매년 갱신 필요.
const HOLIDAYS: Record<string, string> = holidays; // 수집기(collector/stats.mjs)와 같이 쓴다
export const holidayName = (iso: string) => HOLIDAYS[iso];
export const isRestDay = (iso: string) => dow(iso) === 0 || dow(iso) === 6 || !!HOLIDAYS[iso];
// 체크인 다음 날이 쉬는 날이면 '주말 숙박'
export const isWeekendStay = (iso: string) => isRestDay(addDaysISO(iso, 1));

export const fmtDate = (iso: string, withDow = true) =>
  `${+iso.slice(5, 7)}.${+iso.slice(8, 10)}${withDow ? `(${DOW[dow(iso)]})` : ''}`;

// ---- 필터 ----
export type View = 'table' | 'map' | 'calendar' | 'grid';

export interface Filters {
  view: View;
  from: string;
  to: string;
  nights: number;
  sidos: string[];
  types: string[];
  kinds: Kind[];
  people: number; // 정원 하한(N인 이상), 0이면 제한 없음
  pmax: number; // 정원 상한(인원 범위), 0이면 상한 없음
  flags: string[];
  weekend: boolean;
  wait: boolean;
  q: string;
  weRate: RateCond; // 주말 예약률 조건
  wdRate: RateCond; // 평일 예약률 조건
  mine: boolean; // 즐겨찾기(내 휴양림)만
  sort: 'date' | 'count' | 'name' | 'dist' | 'review' | 'popular' | 'price' | 'recent';
}

// 오늘처럼 모든 객실이 '정보 없음'인 앞쪽 날짜는 건너뛴다
export function firstDataIdx(status: Status) {
  for (let i = 0; i < status.days; i++) {
    for (const f of status.forests) for (const g of f.goods) if (g.s[i] && g.s[i] !== '.') return i;
  }
  return 0;
}

export const defaultFilters = (start: string, days: number, skip = 0): Filters => ({
  view: 'table',
  from: addDaysISO(start, skip),
  to: addDaysISO(start, Math.max(0, days - 1)),
  nights: 1,
  sidos: [],
  types: [],
  kinds: [],
  people: 0,
  pmax: 0,
  flags: [],
  weekend: false,
  wait: false,
  q: '',
  weRate: '',
  wdRate: '',
  mine: false,
  sort: 'date',
});

const LIST_KEYS = ['sidos', 'types', 'kinds', 'flags'] as const;

export function filtersFromURL(base: Filters): Filters {
  const p = new URLSearchParams(location.search);
  const f: Filters = { ...base };
  if (p.get('view')) f.view = p.get('view') as View;
  if (p.get('from')) f.from = p.get('from')!;
  if (p.get('to')) f.to = p.get('to')!;
  // 저장해 둔 주소의 지난 날짜는 오늘부터로 당긴다(이슈 #58)
  if (f.from < base.from) f.from = base.from;
  if (f.to < f.from) f.to = base.to;
  if (p.get('nights')) f.nights = Math.min(3, Math.max(1, +p.get('nights')!));
  for (const k of LIST_KEYS) if (p.get(k)) (f as any)[k] = p.get(k)!.split(',').filter(Boolean);
  if (p.get('people')) f.people = +p.get('people')!;
  const pmax = Number(p.get('pmax'));
  f.pmax = pmax > 0 && pmax >= f.people ? pmax : 0;
  f.weekend = p.get('weekend') === '1';
  f.wait = p.get('wait') === '1';
  f.mine = p.get('mine') === '1';
  if (p.get('q')) f.q = p.get('q')!;
  if (RATE_CONDS.some((c) => c.value === p.get('we'))) f.weRate = p.get('we') as RateCond;
  if (RATE_CONDS.some((c) => c.value === p.get('wd'))) f.wdRate = p.get('wd') as RateCond;
  if (p.get('sort')) f.sort = p.get('sort') as Filters['sort'];
  return f;
}

export function filtersToURL(f: Filters, base: Filters) {
  const p = new URLSearchParams();
  if (f.view !== 'table') p.set('view', f.view);
  if (f.from !== base.from) p.set('from', f.from);
  if (f.to !== base.to) p.set('to', f.to);
  if (f.nights !== 1) p.set('nights', String(f.nights));
  for (const k of LIST_KEYS) if (f[k].length) p.set(k, f[k].join(','));
  if (f.people) p.set('people', String(f.people));
  if (f.pmax) p.set('pmax', String(f.pmax));
  if (f.weekend) p.set('weekend', '1');
  if (f.wait) p.set('wait', '1');
  if (f.mine) p.set('mine', '1');
  if (f.q) p.set('q', f.q);
  if (f.weRate) p.set('we', f.weRate);
  if (f.wdRate) p.set('wd', f.wdRate);
  if (f.sort !== 'date') p.set('sort', f.sort);
  const qs = p.toString();
  const forest = new URLSearchParams(location.search).get('forest');
  const extra = forest ? `${qs ? '&' : ''}forest=${forest}` : '';
  history.replaceState(null, '', `${location.pathname}${qs || extra ? '?' : ''}${qs}${extra}`);
}

export const isOpen = (c: string | undefined, wait: boolean) => c === 'A' || (wait && !!c && c >= '1' && c <= '9');

export interface GoodsResult {
  goods: Goods;
  hits: number[]; // 조건을 만족하는 체크인 날짜 인덱스
}

export interface ForestResult {
  forest: Forest;
  goods: GoodsResult[];
  hitDates: Map<number, number>; // 날짜 인덱스 -> 가능 객실 수
  total: number;
  first: number;
  dist?: number;
  rate: Rate;
  prices: KindPrice[]; // 시설별 주말 평균 요금(고른 시설만)
  price: KindPrice | null; // 가격순 정렬 기준: 숙소 평균, 숙소가 없으면 야영장 평균
  fresh: number; // 조건에 맞는 자리 중 최근 RECENT_HOURS 안에 새로 빈(취소 등) 객실·날짜 수
  freshAt: number; // 그중 가장 최근 확인 시각(ms)
  newNow: number; // 그중 직전 수집 대비 이번 수집에서 새로 빈 수
}

// ---- 새로 빈 자리 ----
// changes.json(수집기가 직전 수집 대비 완료·대기 → 예약가능으로 바뀐 자리를 72시간 보관)을 객실·날짜로 찾기 쉽게 만든다
export const RECENT_HOURS = 24;
export type Fresh = Map<string, Map<number, number>>; // goodsId -> 날짜 인덱스 -> 확인 시각(ms)
export function freshIndex(status: Status, changes: Change[]): { fresh: Fresh; latestAt: number } {
  const fresh: Fresh = new Map();
  const start = isoOf(status.start);
  const latestAt = Date.parse(status.generatedAt);
  for (const c of changes) {
    const at = Date.parse(c.at);
    const i = diffISO(start, isoOf(c.date));
    if (i < 0 || !(at > 0)) continue;
    let m = fresh.get(c.goods);
    if (!m) fresh.set(c.goods, (m = new Map()));
    if (!(m.get(i)! >= at)) m.set(i, at);
  }
  return { fresh, latestAt };
}

export function goodsPasses(g: Goods, f: Filters) {
  if (f.kinds.length && !f.kinds.includes(g.kind)) return false;
  if (f.people && g.cap < f.people) return false;
  if (f.pmax && g.cap > f.pmax) return false;
  for (const fl of f.flags) if (!g.flags.includes(fl)) return false;
  return true;
}

// ---- 예약률 ----
export type RateCond = '' | 'g90' | 'g70' | 'g50' | 'l70' | 'l50' | 'l30';
export const RATE_CONDS: { value: RateCond; label: string }[] = [
  { value: '', label: '전체' },
  { value: 'g90', label: '90% 이상' },
  { value: 'g70', label: '70% 이상' },
  { value: 'g50', label: '50% 이상' },
  { value: 'l70', label: '70% 미만' },
  { value: 'l50', label: '50% 미만' },
  { value: 'l30', label: '30% 미만' },
];
export interface Rate { we: number | null; wd: number | null } // 0~100, 표본이 적으면 null
const MIN_SAMPLE = 10;

// 고른 시설(숙소/야영장)만 합쳐서 예약률을 낸다
export function rateOf(fo: Forest, kinds: Kind[]): Rate {
  const we = [0, 0], wd = [0, 0];
  for (const [k, v] of Object.entries(fo.booking || {}) as [Kind, { we: number[]; wd: number[] }][]) {
    if (kinds.length && !kinds.includes(k)) continue;
    we[0] += v.we[0]; we[1] += v.we[1]; wd[0] += v.wd[0]; wd[1] += v.wd[1];
  }
  const pct = ([a, b]: number[]) => (b >= MIN_SAMPLE ? Math.round((a / b) * 100) : null);
  return { we: pct(we), wd: pct(wd) };
}

const ratePasses = (v: number | null, c: RateCond) => {
  if (!c) return true;
  if (v == null) return false;
  const n = +c.slice(1);
  return c[0] === 'g' ? v >= n : v < n;
};

export function forestPasses(fo: Forest, f: Filters) {
  if (f.sidos.length && !f.sidos.includes(fo.sido)) return false;
  if (f.types.length && !f.types.includes(fo.type)) return false;
  if (f.q) {
    const q = f.q.replace(/\s/g, '');
    if (!(fo.name + fo.sigungu + fo.sidoName).replace(/\s/g, '').includes(q)) return false;
  }
  return true;
}

export interface Extra { favs?: Set<string>; fresh?: Fresh; latestAt?: number }

export function compute(status: Status, f: Filters, origin?: { lat: number; lng: number } | null, extra: Extra = {}): ForestResult[] {
  const recentFrom = (extra.latestAt ?? Date.parse(status.generatedAt)) - RECENT_HOURS * 3600e3;
  const start = isoOf(status.start);
  const lo = Math.max(0, diffISO(start, f.from));
  const hi = Math.min(status.days - 1, diffISO(start, f.to));
  const restIdx: boolean[] = [];
  for (let i = 0; i < status.days; i++) restIdx[i] = isWeekendStay(addDaysISO(start, i));

  const out: ForestResult[] = [];
  for (const fo of status.forests) {
    if (!forestPasses(fo, f)) continue;
    if (f.mine && !extra.favs?.has(fo.id)) continue;
    const rate = rateOf(fo, f.kinds);
    if (!ratePasses(rate.we, f.weRate) || !ratePasses(rate.wd, f.wdRate)) continue;
    const goods: GoodsResult[] = [];
    const hitDates = new Map<number, number>();
    let total = 0;
    let first = Infinity;
    let fresh = 0, freshAt = 0, newNow = 0;
    for (const g of fo.goods) {
      if (!goodsPasses(g, f)) continue;
      const hits: number[] = [];
      for (let i = lo; i <= hi; i++) {
        if (f.weekend && !restIdx[i]) continue;
        let ok = true;
        for (let k = 0; k < f.nights; k++) if (!isOpen(g.s[i + k], f.wait)) { ok = false; break; }
        if (ok) {
          hits.push(i);
          hitDates.set(i, (hitDates.get(i) || 0) + 1);
          const at = extra.fresh?.get(g.id)?.get(i);
          if (at && at >= recentFrom && g.s[i] === 'A') {
            fresh++;
            if (at > freshAt) freshAt = at;
            if (at === extra.latestAt) newNow++;
          }
        }
      }
      if (hits.length) {
        goods.push({ goods: g, hits });
        total += hits.length;
        if (hits[0] < first) first = hits[0];
      }
    }
    const prices = hasRoomCond(f) ? matchedPrices(goods, f) : pricesOf(fo, f.kinds);
    const price = prices.find((p) => p.kind === '01') ?? prices[0] ?? null;
    const r: ForestResult = { forest: fo, goods, hitDates, total, first, rate, prices, price, fresh, freshAt, newNow };
    if (origin && fo.lat != null && fo.lng != null) r.dist = haversine(origin, { lat: fo.lat, lng: fo.lng! });
    out.push(r);
  }
  const by = {
    date: (a: ForestResult, b: ForestResult) => a.first - b.first || b.total - a.total,
    count: (a: ForestResult, b: ForestResult) => b.total - a.total,
    name: (a: ForestResult, b: ForestResult) => a.forest.name.localeCompare(b.forest.name, 'ko'),
    dist: (a: ForestResult, b: ForestResult) => (a.dist ?? 1e9) - (b.dist ?? 1e9),
    review: (a: ForestResult, b: ForestResult) => reviewTotal(b.forest) - reviewTotal(a.forest),
    popular: (a: ForestResult, b: ForestResult) => (b.rate.we ?? -1) - (a.rate.we ?? -1) || (b.rate.wd ?? -1) - (a.rate.wd ?? -1),
    price: (a: ForestResult, b: ForestResult) => byPrice(a, b) || a.first - b.first,
    recent: (a: ForestResult, b: ForestResult) => b.freshAt - a.freshAt || b.fresh - a.fresh || a.first - b.first,
  }[f.sort === 'dist' && !origin ? 'date' : f.sort] || ((a: ForestResult, b: ForestResult) => a.first - b.first);
  return out.sort((a, b) => (b.total ? 1 : 0) - (a.total ? 1 : 0) || by(a, b));
}

// ---- 결과가 적을 때의 대안 ----
// 시·도 경계가 맞닿은 지역 코드(SIDOS 의 code). 제주는 섬이라 없다
export const NEIGHBOR_SIDOS: Record<string, string[]> = {
  '1': ['2', '3', '4'],
  '2': ['1', '3', '7'],
  '3': ['1', '2', '4', '5', '7'],
  '4': ['1', '3', '5'],
  '5': ['3', '4', '6', '7', '8'],
  '6': ['5', '8'],
  '7': ['2', '3', '5', '8'],
  '8': ['5', '6', '7'],
  '9': [],
};

export const FEW_RESULTS = 3; // 이보다 적으면 대안을 보여 준다

export const countForests = (status: Status, f: Filters, extra: Extra = {}) =>
  compute(status, f, null, extra).filter((r) => r.total > 0).length;

export interface Alternative { key: 'kinds' | 'weekend' | 'neighbor' | 'wait' | 'people'; count: number; label: string; hint: string; patch: Partial<Filters> }

// 지금 조건에서 한 가지만 바꿨을 때 휴양림 수가 늘어나는 것만 돌려준다(화면이 가진 status 로 계산)
export function alternatives(status: Status, f: Filters, base: Filters, extra: Extra = {}): Alternative[] {
  const now = countForests(status, f, extra);
  if (now >= FEW_RESULTS) return [];
  const tries: (Omit<Alternative, 'count' | 'label'> & { text: string })[] = [];
  if (f.kinds.length === 1) {
    const other = f.kinds[0] === '01' ? '02' : '01';
    tries.push({ key: 'kinds', text: `${kindName(other)} 포함`, hint: '시설(숙소·야영장) 조건을 풉니다', patch: { kinds: [] } });
  }
  if (f.weekend || f.from !== base.from || f.to !== base.to) {
    // 지금 기간이 끝난 뒤의 첫 금~토 체크인
    const from = addDaysISO(f.to, ((5 - dow(f.to) + 6) % 7) + 1);
    if (from <= base.to) {
      const sat = addDaysISO(from, 1);
      const to = sat > base.to ? base.to : sat;
      const range = from === to ? fmtDate(from, false) : `${fmtDate(from, false)}~${fmtDate(to, false)}`;
      tries.push({ key: 'weekend', text: `다음 주말(${range})`, hint: '체크인 기간을 다음 주말로 옮깁니다', patch: { from, to, weekend: true } });
    }
  }
  if (f.sidos.length) {
    const sidos = SIDOS.map((s) => s.code).filter((c) => f.sidos.includes(c) || f.sidos.some((x) => NEIGHBOR_SIDOS[x]?.includes(c)));
    const added = SIDOS.filter((s) => sidos.includes(s.code) && !f.sidos.includes(s.code)).map((s) => s.name);
    if (added.length) tries.push({ key: 'neighbor', text: '이웃 지역 포함', hint: `${added.join(', ')}까지 봅니다`, patch: { sidos } });
  }
  if (!f.wait) tries.push({ key: 'wait', text: '대기 가능 포함', hint: '대기 신청할 수 있는 날짜도 봅니다', patch: { wait: true } });
  if (f.people || f.pmax) tries.push({ key: 'people', text: '인원 조건 없이', hint: '객실 정원을 가리지 않고 봅니다', patch: { people: 0, pmax: 0 } });
  return tries.flatMap(({ text, ...t }) => {
    const count = countForests(status, { ...f, ...t.patch }, extra);
    return count > now ? [{ ...t, count, label: `${text} ${count}곳` }] : [];
  });
}

export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const statusLabel = (c: string) =>
  c === 'A' ? '예약가능' : c >= '1' && c <= '9' ? `대기${c}` : c === 'F' ? '완료' : c === 'C' ? '휴무' : c === 'R' ? '공사·점검' : c === 'P' ? '추첨·우선예약' : '-';
export const statusShort = (c: string) =>
  c === 'A' ? '예' : c >= '1' && c <= '9' ? `대${c}` : c === 'F' ? '완' : c === 'C' ? '휴' : c === 'R' ? '공' : c === 'P' ? '추' : '';

export const RESERVE_URL = 'https://www.foresttrip.go.kr/rep/or/sssn/monthRsrvtStatus.do?hmpgId=FRIP&menuId=001004';
export const kindName = (k: string) => (k === '01' ? '숙소' : '야영장');

export const cellClass = (c: string) =>
  c === 'A' ? 's-A' : c >= '1' && c <= '9' ? 's-W' : c === 'F' ? 's-F' : c === 'C' ? 's-C' : c === 'R' ? 's-R' : c === 'P' ? 's-P' : 's-0';

// ---- 요금 ----
// 주말 1박 평균 요금(비수기 주말 요금 기준). 고른 시설(숙소/야영장)에서 요금표가 있는 객실만 평균 낸다.
export function weekendPriceOf(fo: Forest, kinds: Kind[]): number | null {
  let sum = 0, n = 0;
  for (const g of fo.goods) {
    if (!g.pr?.[1] || (kinds.length && !kinds.includes(g.kind))) continue;
    sum += g.pr[1];
    n++;
  }
  return n ? Math.round(sum / n / 100) * 100 : null;
}
// 숙소와 야영장은 요금 차이가 커서 시설별로 따로 평균 낸다(시설 조건이 있으면 그 시설만)
// from: 조건에 맞는 객실의 최저 요금(cap 은 그 객실 정원, big 은 큰 객실). 없으면 휴양림의 시설별 평균
export interface KindPrice { kind: Kind; won: number; from?: boolean; cap?: number; big?: boolean }
export function pricesOf(fo: Forest, kinds: Kind[]): KindPrice[] {
  return (['01', '02'] as const)
    .filter((k) => !kinds.length || kinds.includes(k))
    .map((k) => ({ kind: k, won: weekendPriceOf(fo, [k]) }))
    .filter((p): p is KindPrice => p.won != null);
}
// 객실을 가리는 조건(시설·인원·편의)이 있으면 요금은 평균이 아니라 조건에 맞는 객실 기준이다
export const hasRoomCond = (f: Filters) => !!(f.kinds.length || f.people || f.pmax || f.flags.length);
// 정원이 요청 인원의 2배 이상
export const isBigRoom = (g: { cap: number }, f: Filters) => f.people > 0 && g.cap >= f.people * 2;
// 조건·날짜에 맞는 객실 가운데 시설별 주말 1박 최저 요금(같은 값이면 작은 객실)
export function matchedPrices(goods: GoodsResult[], f: Filters): KindPrice[] {
  return (['01', '02'] as const).flatMap((kind) => {
    const g = goods.map((r) => r.goods).filter((x) => x.kind === kind && x.pr?.[1]).sort((a, b) => a.pr![1] - b.pr![1] || a.cap - b.cap)[0];
    return g ? [{ kind, won: g.pr![1], from: true, cap: g.cap, big: isBigRoom(g, f) }] : [];
  });
}
// 가격순: 숙소와 야영장 요금을 섞어 비교하지 않도록 숙소 있는 곳을 먼저, 야영장만 있는 곳을 그다음, 요금 정보 없는 곳을 맨 뒤에 둔다
const priceRank = (r: ForestResult) => (r.price ? (r.price.kind === '01' ? 0 : 1) : 2);
export const byPrice = (a: ForestResult, b: ForestResult) =>
  priceRank(a) - priceRank(b) || (a.price?.won ?? 0) - (b.price?.won ?? 0);
export const fmtWon = (n: number) => (n >= 10000 ? `${(n / 10000).toFixed(1).replace(/\.0$/, '')}만원` : `${n.toLocaleString()}원`);

// ---- 네이버 리뷰 ----
export const reviewTotal = (f: Forest) => (f.naver ? f.naver.v + f.naver.b : 0);
export const naverPlaceUrl = (f: Forest) =>
  f.naver ? `https://m.place.naver.com/place/${f.naver.id}/review/visitor` : `https://map.naver.com/p/search/${encodeURIComponent(f.name)}`;
export const compactNum = (n: number) => (n >= 10000 ? `${(n / 10000).toFixed(1).replace(/\.0$/, '')}만` : n.toLocaleString());

export const SORTS: { value: Filters['sort']; label: string }[] = [
  { value: 'date', label: '가까운 날짜순' },
  { value: 'count', label: '빈자리 많은 순' },
  { value: 'review', label: '리뷰 많은 순' },
  { value: 'popular', label: '주말 예약률 높은 순' },
  { value: 'price', label: '주말 요금 낮은 순' },
  { value: 'recent', label: `최근 ${RECENT_HOURS}시간 새로 빈 순` },
  { value: 'name', label: '이름순' },
  { value: 'dist', label: '가까운 거리순' },
];
