import { AD_CLIENT, AD_NOTICE, STAY_TEXT, STAY_URL } from '../lib/monetize.mjs';

// 만실(결과 없음) 화면 하단: 근처 숙소 안내 한 줄 + 광고 자리표시.
// 링크가 없으면 표시 문구·링크 없이 안내만, 광고 게시자 ID가 없으면 광고 자리는 렌더링하지 않는다.
export function StayAd() {
  if (!STAY_URL && !AD_CLIENT) return null; // 보여 줄 곳이 없으면 안내 문장만 남기지 않는다(이슈 #103)
  return (
    <aside className="stay-ad" aria-label="근처 숙소 안내">
      <p className="stay-line">
        {STAY_TEXT}
        {STAY_URL && <> <a href={STAY_URL} target="_blank" rel="sponsored noopener noreferrer" data-ga-item="stay">근처 숙소 보기</a></>}
      </p>
      {STAY_URL && <p className="stay-note">{AD_NOTICE}</p>}
      {AD_CLIENT && <div className="ad-slot" data-ad-client={AD_CLIENT} aria-hidden="true" />}
    </aside>
  );
}
