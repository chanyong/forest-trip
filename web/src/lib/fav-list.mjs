// 내 휴양림(즐겨찾기) 저장 형식과 첫 화면 '내 휴양림 빈자리' 계산. 저장은 이 브라우저의 localStorage 뿐이다(이슈 #81).
// 정적 휴양림 페이지의 담기 버튼(scripts/forest-actions.mjs)도 같은 키·형식을 쓴다
export const FAV_KEY = 'favForests';

export function parseFavs(raw) {
  try {
    const v = JSON.parse(raw || '[]');
    return Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string'))] : [];
  } catch { return []; }
}

export function toggleId(favs, id) {
  const next = new Set(favs);
  if (next.has(id)) next.delete(id); else next.add(id);
  return next;
}

// 담은 순서대로. 자료에 없는 id(없어진 휴양림 등)는 건너뛴다.
// nearest 는 가장 가까운 예약가능 체크인 날짜 인덱스(없으면 null), weekend 는 weekendIdx 날짜에 빈 객실 수
export function favVacancies(forests, favs, weekendIdx) {
  const byId = new Map(forests.map((f) => [f.id, f]));
  return [...favs].flatMap((id) => {
    const f = byId.get(id);
    if (!f) return [];
    let total = 0, weekend = 0, nearest = null;
    for (const g of f.goods) {
      for (let i = 0; i < g.s.length; i++) {
        if (g.s[i] !== 'A') continue;
        total++;
        if (nearest === null || i < nearest) nearest = i;
      }
      if (weekendIdx.some((i) => g.s[i] === 'A')) weekend++;
    }
    return [{ id, name: f.name, total, weekend, nearest }];
  });
}
