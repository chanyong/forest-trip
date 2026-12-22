// 지난 날짜 빼기(이슈 #58). 수집본의 start 는 수집한 날이라, 자정이 지나면 어제 날짜가 맨 앞에 남는다.
// 웹 앱과 정적 생성(build-static)이 같이 쓴다.

/** 한국 시간 기준 오늘 'YYYY-MM-DD' */
export const todayKST = (now = Date.now()) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);

const toUTC = (ymd) => Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8));

/** status 의 start·days·객실별 날짜 문자열에서 오늘보다 앞선 날짜를 잘라 낸다. 자를 것이 없으면 그대로 돌려준다. */
export function trimPast(status, today = todayKST()) {
  const ymd = today.replaceAll('-', '');
  const skip = Math.round((toUTC(ymd) - toUTC(status.start)) / 864e5);
  if (!(skip > 0)) return status;
  return {
    ...status,
    start: ymd,
    days: Math.max(0, status.days - skip),
    forests: status.forests.map((f) => ({ ...f, goods: f.goods.map((g) => ({ ...g, s: g.s.slice(skip) })) })),
  };
}
