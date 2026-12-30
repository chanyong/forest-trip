// 숲나들e 월별현황 한 칸 → 상태 글자, 그리고 '새로 열린 자리' 판단. 수집기(crawl.mjs)와 시험이 같이 쓴다.
// A 예약가능 · 1~9 대기(다음 대기 순번) · F 완료 · C 휴무 · R 공사/점검 · P 추첨·우선예약 · . 기간 밖/정보 없음

/** @param {object} r 응답 한 줄  @param {Map<string,number>} unknown 모르는 상태값을 센다(meta.json 의 unknownCodes) */
export function encode(r, unknown) {
  switch (r.rsrvtAvail) {
    case 'Y': {
      if (!r.rsrvtCnt) return 'A';
      const max = r.goodsMxmmWtngCnt || 0;
      const w = r.wtngCnt || 0;
      if (r.wtngPssblYn !== 'N' && w < max) return String(Math.min(9, w + 1));
      return 'F';
    }
    case 'PRNSL_DAY': return 'C';
    case 'REPAIR': return 'R';
    case 'DRLTS': // 추첨제 기간
    case 'WEEKEND_DRLTS': // 주말 추첨(2026-10-28부터 확인, 이슈 #86)
    case 'PRIOR': return 'P'; // 우선예약 기간
    case 'NOTOPEN': // 아직 열리지 않음(2026-11-01부터 확인, 이슈 #86)
    case 'BEFORE_DATE':
    case 'OVER_DATE': return '.';
    default:
      // 모르는 값을 '완료'로 세면 예약률이 부풀려진다(#86). '정보 없음'으로 두면 분모·분자에서 모두 빠진다.
      unknown.set(r.rsrvtAvail, (unknown.get(r.rsrvtAvail) || 0) + 1);
      return '.';
  }
}

/** 직전 수집의 before 가 지금 now 로 바뀐 것을 '새로 열린 자리'(취소 등)로 볼지. 추첨(P)·기간 밖(.)에서 열린 것은 취소가 아니다 */
export const isNewlyOpened = (before, now) => now === 'A' && !!before && before !== 'A' && before !== '.' && before !== 'P';
