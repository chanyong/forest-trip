// 정적 휴양림 페이지의 '휴양림 홈페이지' 버튼. 예약 버튼이 같은 곳을 열면 내지 않는다(이슈 #79, 판단은 앱의 빠른 보기와 같은 homepageUrl)
import { homepageUrl } from '../src/lib/reserve.mjs';

export function homepageButton(url, esc) {
  const href = homepageUrl(url);
  return href ? `<a class="btn" href="${esc(href)}" target="_blank" rel="noopener">휴양림 홈페이지 ↗</a>` : '';
}
