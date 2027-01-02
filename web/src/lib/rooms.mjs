// 목록의 '객실별'은 빈자리 있는 객실 몇 개만 먼저 보여 준다(이슈 #103). 나머지는 빠른 보기의 객실 × 날짜 표에서 본다.
export const ROOM_PREVIEW = 5;
export const DATE_PREVIEW = 6;

/** 새로 빈 객실 먼저(최근 새로 열린 자리를 가리지 않게), 그다음 가까운 날짜가 있는 객실부터(같은 날짜면 숙소 먼저, 그다음 빈 날이 많은 순) limit 개. more 는 줄여서 안 보이는 객실 수 */
export function previewRooms(goods, limit = ROOM_PREVIEW) {
  const sorted = [...goods].sort((a, b) => Number(!!b.fresh) - Number(!!a.fresh) || a.hits[0] - b.hits[0] || (a.goods?.kind ?? '').localeCompare(b.goods?.kind ?? '') || b.hits.length - a.hits.length);
  return { shown: sorted.slice(0, limit), more: Math.max(0, sorted.length - limit) };
}
