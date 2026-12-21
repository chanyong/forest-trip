// 이슈 #52: 만실일 때 '근처 숙소' 안내와 광고 자리표시.
// 제휴 링크·애드센스 게시자 ID는 아직 없다(대표가 가입한 뒤 Vercel 환경변수로 넣는다).
//   VITE_STAY_AFFILIATE_URL : 숙박 제휴 링크(https 주소). 비면 링크 없는 안내만 보인다.
//   VITE_ADSENSE_CLIENT     : 애드센스 게시자 ID(ca-pub-...). 비면 광고 자리는 아무것도 그리지 않는다.
// ads.txt 는 게시자 ID를 받은 뒤 web/public/ads.txt 에 "google.com, pub-<숫자>, DIRECT, f08c47fec0942fa0" 한 줄로 만든다(그 전에는 파일을 두지 않는다).

export const STAY_TEXT = '이 조건엔 빈자리가 없어요. 가까운 지역의 숙소도 함께 살펴보세요.';
export const AD_NOTICE = '광고·제휴 링크가 포함되어 있으며, 이용 시 운영자가 수수료를 받을 수 있습니다.';

// 제휴 링크는 https 주소만 받는다. 비었거나 이상한 값이면 null(깨진 링크를 보이지 않기 위해).
export function stayLink(raw) {
  const v = String(raw ?? '').trim();
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' ? u.href : null;
  } catch { return null; }
}

// 애드센스 게시자 ID 형식(ca-pub-숫자)이 아니면 null: 광고 자리는 그리지 않는다.
export function adClient(raw) {
  const v = String(raw ?? '').trim();
  return /^ca-pub-\d{10,20}$/.test(v) ? v : null;
}

export const STAY_URL = stayLink(import.meta.env?.VITE_STAY_AFFILIATE_URL);
export const AD_CLIENT = adClient(import.meta.env?.VITE_ADSENSE_CLIENT);
