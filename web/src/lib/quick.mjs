// 첫 화면의 빠른 조건(이슈 #68). 칩은 필터와 같은 값을 읽고 쓴다(따로 상태를 두지 않는다).

import { byRooms } from './rooms.mjs';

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
  ? [{ href: '/rank/', label: '순위·통계' }] // 주간 리포트·순위·비교표는 그 안의 탭 셋(이슈 #96)
  : []);

/** 지도 목록의 '주말 예약률 높은 순'. 예약률이 없는 곳은 맨 아래, 같으면 빈 객실 많은 순 */
export const byWeekendRate = (a, b) => (b.rate.we ?? -1) - (a.rate.we ?? -1) || byRooms(a, b);

/**
 * '조건 더보기' 안에 접혀 있는 조건 가운데 켜진 수(항목당 1). 좁은 화면(narrow)은 인원·검색·주말예약률도 접힌다.
 * '기간'은 밖의 체크인 날짜 칸에 그대로 보이므로 세지 않는다.
 */
export const hiddenOnCount = (f, narrow) => [
  f.nights !== 1, f.weekend, f.wait, f.mine, f.types.length, f.kinds.length, f.flags.length, f.wdRate,
  narrow && (f.people || f.pmax), narrow && f.q, narrow && f.weRate,
].filter(Boolean).length;

/** '초기화'를 보일지: 조건이 하나라도 기본값과 다른지(보기 방식·정렬은 조건이 아니다) */
export const anyConditionOn = (f, base) => !!(
  hiddenOnCount(f, true) || f.sidos.length || f.from !== base.from || f.to !== base.to
);

const md = (iso) => `${+iso.slice(5, 7)}.${+iso.slice(8, 10)}`;
/**
 * 조건을 건 첫 화면 큰 제목의 앞부분(이슈 #103): '서울/인천/경기 · 1.2 · 4인 이상'. 조건이 없으면 ''.
 * sidoNames 는 고른 지역 이름. 이름으로 적지 않는 조건은 '조건 N개'로 묶는다
 */
export function condTitle(f, base, sidoNames) {
  if (!anyConditionOn(f, base)) return '';
  const parts = [];
  if (f.sidos.length) parts.push(sidoNames.length > 2 ? `${sidoNames[0]} 외 ${sidoNames.length - 1}곳` : sidoNames.join('·'));
  if (f.from !== base.from || f.to !== base.to) parts.push(f.from === f.to ? md(f.from) : `${md(f.from)}~${md(f.to)}`);
  if (f.people) parts.push(f.pmax ? `${f.people}~${f.pmax}인` : `${f.people}인 이상`);
  if (f.kinds.length === 1) parts.push(f.kinds[0] === '01' ? '숙소' : '야영장');
  if (f.q) parts.push(`'${f.q}'`);
  // '이번 주말'처럼 기간과 함께 켜지는 '주말·연휴만'은 따로 세지 않는다
  const rest = [f.nights !== 1, f.weekend && f.from === base.from && f.to === base.to, f.wait, f.mine, f.types.length, f.kinds.length > 1, f.flags.length, f.wdRate, f.weRate, f.pmax && !f.people].filter(Boolean).length;
  if (rest) parts.push(`${parts.length ? '외 ' : ''}조건 ${rest}개`);
  return parts.join(' · ');
}
