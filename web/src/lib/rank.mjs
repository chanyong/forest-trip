// 주간 스냅샷(collector/weekly.mjs)으로 순위를 매기는 순수 함수. 정적 생성과 수집기가 같이 쓴다. (이슈 #62)
// metric: weekend 주말 예약률 · weekday 평일 예약률 · open 이번 주말에 자리가 있는 곳의 주말 예약률
//         price 주말 1박 평균 요금(낮은 순) · fresh 새로 빈 자리(많은 순) · up/down 전주 대비 예약률(day: 'we' | 'wd')
//         rating 네이버 별점(높은 순, 방문자 리뷰 MIN_REVIEWS 건 이상인 곳만. sample 은 방문자 리뷰 수)
// kind('01' 숙소 / '02' 야영장)는 fresh·rating 을 빼고 반드시 준다. sido 를 주면 그 지역만.
// 결과 { items: [{ rank, value, sample, id, name, type, sido, sidoName, sigungu, ... }], excluded }
// excluded 는 그 시설이 있는데 표본이 모자라거나 값이 없어 빠진 곳의 수.
// 예약률은 % 소수 첫째 자리(거의 다 찬 곳이 100% 가 되지 않게). sample 은 받는 칸 수.

export const MIN_SAMPLE = 100;
export const MIN_REVIEWS = 100; // 별점 순위에 드는 방문자 리뷰 수

const RATE_METRICS = ['weekend', 'weekday', 'open', 'up', 'down'];
const round1 = (n) => Math.round(n * 10) / 10;
const rate = (cell, min) => (cell && cell[1] > 0 && cell[1] >= min ? round1((cell[0] / cell[1]) * 100) : null);
const WEEK = 7 * 864e5;

// 한 휴양림의 값. null = 대상 아님, {value: null} = 표본 미달·값 없음
function measure(f, { metric, kind, day, min, before }) {
  if (metric === 'fresh') {
    const sample = Object.values(f.kinds).reduce((n, k) => n + (k.we?.[1] || 0) + (k.wd?.[1] || 0), 0);
    return f.fresh > 0 ? { value: f.fresh, sample } : null;
  }
  if (metric === 'rating') {
    if (!f.naver) return null;
    const [star, reviews] = f.naver;
    return { value: reviews >= min ? star : null, sample: reviews };
  }
  const k = f.kinds[kind];
  if (!k) return null;
  if (metric === 'price') {
    const sample = k.we?.[1] || 0;
    return { value: sample >= min ? (k.price?.[0] ?? null) : null, sample, min: k.price?.[1] };
  }
  if (metric === 'up' || metric === 'down') {
    const to = rate(k[day], min);
    const from = rate(before.get(f.id)?.kinds[kind]?.[day], min);
    const sample = k[day]?.[1] || 0;
    if (to == null || from == null) return { value: null, sample };
    const value = round1(to - from);
    return (metric === 'up' ? value > 0 : value < 0) ? { value, sample, from, to } : null;
  }
  const cell = metric === 'weekday' ? k.wd : k.we;
  const m = { value: rate(cell, min), sample: cell?.[1] || 0 };
  if (metric !== 'open' || m.value == null) return m;
  return k.open[0] > 0 ? { ...m, open: k.open[0] } : null;
}

export function rank(snapshot, { metric, kind, sido, day = 'we', prev, minSample } = {}) {
  const isRate = RATE_METRICS.includes(metric);
  if (!isRate && !['price', 'fresh', 'rating'].includes(metric)) throw new Error(`모르는 순위: ${metric}`);
  if (metric !== 'fresh' && metric !== 'rating' && kind !== '01' && kind !== '02') throw new Error('kind 는 01 또는 02');

  let before;
  if (metric === 'up' || metric === 'down') {
    // 한 주를 건너뛴 파일은 '전주 대비'가 아니다
    if (!prev || Date.parse(snapshot.monday) - Date.parse(prev.monday) !== WEEK) return { items: [], excluded: 0 };
    before = new Map(prev.forests.map((f) => [f.id, f]));
  }
  // 요금은 표에 적힌 값이라 기본 표본 기준을 걸지 않는다
  const min = minSample ?? (isRate ? MIN_SAMPLE : metric === 'rating' ? MIN_REVIEWS : 0);

  const rows = [];
  let excluded = 0;
  for (const f of snapshot.forests) {
    if (sido && f.sido !== sido) continue;
    const m = measure(f, { metric, kind, day, min, before });
    if (!m) continue;
    if (m.value == null) { excluded++; continue; }
    const { id, name, type, sidoName, sigungu } = f;
    rows.push({ ...m, id, name, type, sido: f.sido, sidoName, sigungu });
  }

  const dir = metric === 'price' || metric === 'down' ? 1 : -1;
  rows.sort((a, b) => dir * (a.value - b.value) || b.sample - a.sample || a.name.localeCompare(b.name, 'ko'));
  let place = 0;
  const items = rows.map((r, i) => {
    if (i === 0 || r.value !== rows[i - 1].value) place = i + 1;
    return { rank: place, ...r };
  });
  return { items, excluded };
}
