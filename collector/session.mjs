// 숲나들e 비로그인 세션(쿠키 + CSRF)과 재시도. 시험은 web/scripts/session.test.mjs (가짜 응답만 쓴다).
export const BASE = 'https://www.foresttrip.go.kr';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
// 첫 연결 재시도 간격(이슈 #58). 최대 4번 시도하고 그 뒤에는 그 회차를 실패로 끝낸다
export const INIT_RETRY_MS = [15000, 60000, 180000];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** 연결 실패(시간 초과·끊김)와 서버 오류(5xx)만 다시 시도한다. 403·429 같은 거절이나 화면 구조 변경은 바로 끝낸다 */
const isTransient = (e) => e?.name === 'TimeoutError' || e?.message === 'fetch failed' || e?.message === 'terminated' || e?.status >= 500;

export class Session {
  cookies = new Map();
  token = null;
  constructor({ fetch: f = fetch, sleep: s = sleep } = {}) { this.fetch = f; this.sleep = s; }
  cookieHeader() { return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '); }
  absorb(res) {
    for (const c of res.headers.getSetCookie?.() || []) {
      const [kv] = c.split(';');
      const i = kv.indexOf('=');
      this.cookies.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim());
    }
  }
  /** 회차를 시작할 때 쓴다 */
  async init(attempt = 0) {
    try {
      await this.open();
    } catch (e) {
      if (attempt >= INIT_RETRY_MS.length || !isTransient(e)) throw e;
      const ms = INIT_RETRY_MS[attempt];
      console.log(`첫 연결 실패(${e.cause?.code || e.message}) → ${ms / 1000}초 뒤 다시 시도 (${attempt + 1}/${INIT_RETRY_MS.length})`);
      await this.sleep(ms);
      await this.init(attempt + 1);
    }
  }
  async open() {
    this.cookies.clear();
    const res = await this.fetch(`${BASE}/main.do?hmpgId=FRIP`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
    if (res.status >= 500) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
    this.absorb(res);
    const html = await res.text();
    this.token = html.match(/_csrf=([0-9a-f-]{36})/)?.[1];
    if (!this.token) throw new Error(`CSRF 토큰을 찾지 못함 (HTTP ${res.status}, 사이트 구조 변경 가능)`);
  }
  async post(url, body, attempt = 0) {
    try {
      const res = await this.fetch(BASE + url, {
        method: 'POST',
        headers: {
          'User-Agent': UA,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Ajax-call': 'true',
          'X-CSRF-TOKEN': this.token,
          Referer: `${BASE}/rep/or/sssn/monthRsrvtStatus.do?hmpgId=FRIP&menuId=001004`,
          Cookie: this.cookieHeader(),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30000),
      });
      this.absorb(res);
      const text = await res.text();
      // 세션 만료: 세션만 한 번 다시 연다(post 의 재시도와 겹쳐 요청이 곱절로 늘지 않게 init 이 아니라 open)
      if (res.status === 403 && attempt < 2) { await this.open(); return this.post(url, body, attempt + 1); }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return JSON.parse(text);
    } catch (e) {
      if (attempt >= 3) throw e;
      await this.sleep(2000 * 2 ** attempt);
      return this.post(url, body, attempt + 1);
    }
  }
}
