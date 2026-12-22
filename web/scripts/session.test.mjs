// 이슈 #58: 수집기의 첫 연결 재시도. 원천 사이트를 부르지 않고 가짜 응답으로만 시험한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INIT_RETRY_MS, Session } from '../../collector/session.mjs';

const TOKEN = '01234567-89ab-cdef-0123-456789abcdef';
const page = () => new Response(`<a href="/x?_csrf=${TOKEN}">`, { status: 200 });
// Actions 로그에 찍힌 모양: TypeError: fetch failed, cause.code=UND_ERR_CONNECT_TIMEOUT
const connectTimeout = () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } }); };

function fake(steps) {
  const calls = [], waits = [];
  const s = new Session({
    fetch: async (url) => { calls.push(url); return (steps[calls.length - 1] || steps.at(-1))(); },
    sleep: async (ms) => { waits.push(ms); },
  });
  return { s, calls, waits };
}

test('정상 회차는 첫 연결 요청이 1번', async () => {
  const { s, calls, waits } = fake([page]);
  await s.init();
  assert.equal(calls.length, 1);
  assert.deepEqual(waits, []);
  assert.equal(s.token, TOKEN);
});

test('연결 시간 초과 두 번 뒤 성공', async () => {
  const { s, calls, waits } = fake([connectTimeout, connectTimeout, page]);
  await s.init();
  assert.equal(calls.length, 3);
  assert.deepEqual(waits, INIT_RETRY_MS.slice(0, 2));
  assert.equal(s.token, TOKEN);
});

test('계속 실패하면 4번에서 멈추고, 대기 합계는 5분 이하', async () => {
  const { s, calls, waits } = fake([connectTimeout]);
  await assert.rejects(s.init(), /fetch failed/);
  assert.equal(calls.length, 4);
  assert.ok(waits.reduce((a, b) => a + b, 0) <= 300000);
});

test('5xx 는 다시 시도', async () => {
  const { s, calls } = fake([() => new Response('', { status: 503 }), page]);
  await s.init();
  assert.equal(calls.length, 2);
});

test('거절(403·429)과 토큰 없는 화면은 다시 시도하지 않는다', async () => {
  for (const status of [403, 429, 200]) {
    const { s, calls } = fake([() => new Response('안내', { status })]);
    await assert.rejects(s.init(), /CSRF/);
    assert.equal(calls.length, 1, `HTTP ${status}`);
  }
});

test('수집 요청 중 세션 만료(403) 뒤 재접속이 실패해도 첫 연결 재시도가 겹쳐 돌지 않는다', async () => {
  let opens = 0;
  const s = new Session({
    fetch: async (url) => { if (url.includes('main.do')) { opens++; connectTimeout(); } return new Response('', { status: 403 }); },
    sleep: async () => {},
  });
  await assert.rejects(s.post('/x', {}), /HTTP 403/);
  assert.equal(opens, 2);
});
