// 화면에 한 줄로 보이는 휴양림 예약률(이슈 #101). 숙소와 야영장은 섞지 않는다:
// 숙소가 있으면 숙소, 숙소가 없거나 '야영장'만 골랐으면 야영장. 상세 화면·순위·비교표의 숙소 값과 같은 계산이다.
export const MIN_SAMPLE = 10;

/** @returns {{we:number|null, wd:number|null, kind:'01'|'02'|null}} */
export function rateOf(forest, kinds = []) {
  const kind = ['01', '02'].find((k) => (!kinds.length || kinds.includes(k)) && forest.booking?.[k]) ?? null;
  const b = kind ? forest.booking[kind] : null;
  const pct = (v) => (v && v[1] >= MIN_SAMPLE ? Math.round((v[0] / v[1]) * 100) : null);
  return { we: pct(b?.we), wd: pct(b?.wd), kind };
}
