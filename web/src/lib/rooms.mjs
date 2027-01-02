// 목록의 '객실별'은 빈자리 있는 객실 몇 개만 먼저 보여 준다(이슈 #103). 나머지는 빠른 보기의 객실 × 날짜 표에서 본다.
export const ROOM_PREVIEW = 5;
export const DATE_PREVIEW = 6;

/** 새로 빈 객실 먼저(최근 새로 열린 자리를 가리지 않게), 그다음 가까운 날짜가 있는 객실부터(같은 날짜면 숙소 먼저, 그다음 빈 날이 많은 순) limit 개. more 는 줄여서 안 보이는 객실 수 */
export function previewRooms(goods, limit = ROOM_PREVIEW) {
  const sorted = [...goods].sort((a, b) => Number(!!b.fresh) - Number(!!a.fresh) || a.hits[0] - b.hits[0] || (a.goods?.kind ?? '').localeCompare(b.goods?.kind ?? '') || b.hits.length - a.hits.length);
  return { shown: sorted.slice(0, limit), more: Math.max(0, sorted.length - limit) };
}

/** 받는 칸이 이보다 적으면 '예약이 없다'고 말할 근거가 못 된다(예약률 표본 기준과 같은 10) */
const CAMP_MIN = 10;
const md = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** 야영장에 예약된 자리(완료·대기)가 하나도 없으면 안내 문장, 아니면 null. start 는 객실 칸 문자열의 첫 날(YYYY-MM-DD) */
export function campNote(forest, start) {
  let first = Infinity, last = -1, cells = 0;
  for (const g of forest.goods) {
    if (g.kind !== '02') continue;
    for (let i = 0; i < g.s.length; i++) {
      const c = g.s[i];
      if (c === 'F' || (c >= '1' && c <= '9')) return null;
      if (c !== 'A') continue;
      cells++;
      if (i < first) first = i;
      if (i > last) last = i;
    }
  }
  if (cells < CAMP_MIN) return null;
  return `${md(addDays(start, first))}~${md(addDays(start, last))} 야영장에 예약된 자리가 하나도 없어요. 운영 중인지 숲나들e에서 확인해 주세요.`;
}

/** 화면의 큰 수: 가장 가까운 날의 빈 객실 수 */
export const nearestRooms = (r) => (r.total ? r.hitDates.get(r.first) : 0);
/** 빈 객실 많은 순: 보이는 수가 먼저, 같으면 객실×날짜 합계. 목록·지도가 같이 쓴다(이슈 #103) */
export const byRooms = (a, b) => nearestRooms(b) - nearestRooms(a) || b.total - a.total;
