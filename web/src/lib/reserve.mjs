// 예약 버튼이 여는 숲나들e 주소(이슈 #67). 앱(ForestDrawer)과 정적 생성(scripts/build-static.mjs)이 같이 쓴다.

/** 휴양림 주소를 쓸 수 없을 때의 공통 주소(월별현황조회) */
export const RESERVE_URL = 'https://www.foresttrip.go.kr/rep/or/sssn/monthRsrvtStatus.do?hmpgId=FRIP&menuId=001004';

const HOST = 'foresttrip.go.kr';

/** 빠른 보기의 '휴양림 홈페이지' 버튼 주소(이슈 #75). 예약 버튼이 같은 곳(http→https·끝 빗금 차이는 같은 곳)을 열면 null */
export function homepageUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    u.protocol = 'https:';
    return u.href === reserveUrl(url) ? null : url;
  } catch {
    return null;
  }
}

/** 휴양림 주소가 숲나들e(foresttrip.go.kr 과 하위 도메인)일 때만 https 로 쓰고, 아니면 공통 주소 */
export function reserveUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return RESERVE_URL;
    if (u.hostname !== HOST && !u.hostname.endsWith(`.${HOST}`)) return RESERVE_URL;
    u.protocol = 'https:';
    return u.href;
  } catch {
    return RESERVE_URL;
  }
}
