// QC 링크 검사의 판정(이슈 #75). 숲나들e(foresttrip.go.kr 과 하위 도메인)로는 요청을 보내지 않고 주소 형식만 본다.
// 검사: web/scripts/qc-links.test.mjs

export function isForesttrip(href) {
  try {
    const u = new URL(href);
    const host = u.hostname.replace(/\.$/, '');
    return host === 'foresttrip.go.kr' || host.endsWith('.foresttrip.go.kr');
  } catch {
    return false;
  }
}

/** 숲나들e 주소의 형식 오류. 정상이면 null */
export function foresttripFormatError(href) {
  if (!isForesttrip(href)) return '숲나들e 주소가 아님';
  return new URL(href).protocol === 'https:' ? null : 'https 가 아님';
}

/** 외부 링크 하나를 확인한다. 리다이렉트는 한 단계씩 따라가며, 숲나들e 로 가는 순간 요청하지 않고 멈춘다.
 *  반환: { status } 또는 { skipped: 요청하지 않은 주소, error: 형식 오류 | null } */
export async function checkLink(href, fetchFn = fetch) {
  let url = href;
  for (let hop = 0; hop <= 20; hop++) {
    if (isForesttrip(url)) return { skipped: url, error: foresttripFormatError(url) };
    const r = await fetchFn(url, { method: 'GET', redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0' } });
    const next = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null;
    if (!next) return { status: r.status };
    url = new URL(next, url).href;
  }
  throw new Error('리다이렉트가 20번을 넘음');
}
