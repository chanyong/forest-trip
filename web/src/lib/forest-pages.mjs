// 휴양림별 정적 페이지를 만들 휴양림 고르기 (이슈 #51).
// 그 휴양림의 고유 데이터(객실·사이트 목록과 수집된 날짜별 예약 상태)가 있어야 페이지를 만든다.
// 데이터가 비어 이름·지역만 다른 페이지는 만들지 않는다(검색엔진이 얇은 중복 페이지로 볼 수 있음).

/** 객실·사이트가 있고, 그중 하나라도 수집된 날짜 상태('.' 이외)가 있으면 true. */
export function hasUniqueData(f) {
  const goods = Array.isArray(f?.goods) ? f.goods : [];
  return goods.some((g) => typeof g.s === 'string' && [...g.s].some((c) => c !== '.'));
}

/** @returns {{ pages: object[], skipped: object[] }} */
export function splitForests(forests) {
  const pages = [], skipped = [];
  for (const f of forests) (hasUniqueData(f) ? pages : skipped).push(f);
  return { pages, skipped };
}
