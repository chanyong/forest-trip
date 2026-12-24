// 첫 화면의 빠른 조건(이슈 #68). 칩은 필터와 같은 값을 읽고 쓴다(따로 상태를 두지 않는다).

const DAY = 864e5;
const toUTC = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const addDays = (iso, n) => new Date(toUTC(iso) + n * DAY).toISOString().slice(0, 10);

/**
 * offset 주 뒤 주말의 체크인 범위(금~토). 수집 기간 min~max 를 넘지 않게 자른다.
 * 필터의 '기간', 요약의 '이번 주말' 칸, 빠른 칩이 같이 쓴다.
 */
export function weekendRange(min, max, offset) {
  const sat = addDays(min, ((6 - new Date(toUTC(min)).getUTCDay() + 7) % 7) + offset * 7);
  const clamp = (d) => (d < min ? min : d > max ? max : d);
  return { from: clamp(addDays(sat, -1)), to: clamp(sat) };
}

/** 지금 필터에서 각 칩이 눌렸는지와, 눌렀을 때 필터에 덮어쓸 값 */
export function quickChips(f, base) {
  const weekend = (key, label, offset) => {
    const r = weekendRange(base.from, base.to, offset);
    const pressed = f.weekend && f.from === r.from && f.to === r.to;
    return { key, label, pressed, patch: pressed ? { from: base.from, to: base.to, weekend: false } : { ...r, weekend: true } };
  };
  const capital = f.sidos.length === 1 && f.sidos[0] === '1'; // '1' = 서울/인천/경기
  const four = f.people === 4 && !f.pmax;
  return [
    weekend('w0', '이번 주말', 0),
    weekend('w1', '다음 주말', 1),
    { key: 'capital', label: '수도권', pressed: capital, patch: { sidos: capital ? [] : ['1'] } },
    { key: 'p4', label: '4인 이상', pressed: four, patch: { people: four ? 0 : 4, pmax: 0 } },
  ];
}

/** patch 를 덮어쓰면 조건이 실제로 달라지는지(같으면 방문 기록을 남기지 않는다) */
export const changesFilters = (f, patch) => Object.entries(patch).some(([k, v]) => String(f[k]) !== String(v));

/** 통계 페이지 링크. config 는 stats-pages.json. 꺼져 있으면 비운다 */
export const statsLinks = (config) => (config.enabled === true
  ? [{ href: '/rank/', label: '휴양림 순위' }, { href: '/stats/', label: '전체 비교표' }]
  : []);
