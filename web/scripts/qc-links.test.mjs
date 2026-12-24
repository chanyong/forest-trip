// 이슈 #75: 품질 점검(qa/qc.mjs)의 링크 검사는 숲나들e 로 요청을 보내지 않고 주소 형식만 본다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLink, foresttripFormatError, isForesttrip } from '../../qa/links.mjs';

// 부른 주소를 적어 두는 가짜 fetch. routes 에 없는 주소는 200
function fakeFetch(routes = {}) {
  const asked = [];
  const fn = async (url, opts) => {
    asked.push(url);
    assert.equal(opts.redirect, 'manual', '리다이렉트를 자동으로 따라가면 숲나들e 로 요청이 나갈 수 있다');
    const [status, location] = routes[url] || [200];
    return { status, headers: new Headers(location ? { location } : {}) };
  };
  return { fn, asked };
}

test('숲나들e 판정은 hostname 으로 한다(비슷한 이름·경로·사용자 정보는 아님)', () => {
  for (const u of ['https://foresttrip.go.kr/', 'https://www.foresttrip.go.kr/0101', 'http://a.b.foresttrip.go.kr', 'https://WWW.FORESTTRIP.GO.KR./x', 'https://user@snrf.foresttrip.go.kr:443/'])
    assert.equal(isForesttrip(u), true, u);
  for (const u of ['https://foresttrip.go.kr.evil.com/', 'https://evilforesttrip.go.kr/', 'https://example.com/?u=foresttrip.go.kr', 'https://www.foresttrip.go.kr@example.com/', 'mailto:a@foresttrip.go.kr', 'abc', ''])
    assert.equal(isForesttrip(u), false, u);
});

test('숲나들e 주소는 https 로 파싱되면 통과, 아니면 이유를 돌려준다', () => {
  assert.equal(foresttripFormatError('https://www.foresttrip.go.kr/0101'), null);
  assert.match(foresttripFormatError('http://www.foresttrip.go.kr/0101'), /https/);
  assert.match(foresttripFormatError('https://foresttrip.go.kr.evil.com/'), /숲나들e/);
  assert.match(foresttripFormatError('https://'), /숲나들e/);
});

test('숲나들e 링크는 요청하지 않고 형식만 확인한다', async () => {
  const { fn, asked } = fakeFetch();
  assert.deepEqual(await checkLink('https://snrf.foresttrip.go.kr/', fn), { skipped: 'https://snrf.foresttrip.go.kr/', error: null });
  assert.equal((await checkLink('http://www.foresttrip.go.kr/0101', fn)).skipped, 'http://www.foresttrip.go.kr/0101');
  assert.deepEqual(asked, []);
});

test('다른 외부 링크는 요청하고 상태 코드를 돌려준다(상대 경로 리다이렉트 포함)', async () => {
  const { fn, asked } = fakeFetch({ 'https://a.example/x': [301, '/y'], 'https://a.example/y': [404] });
  assert.deepEqual(await checkLink('https://a.example/x', fn), { status: 404 });
  assert.deepEqual(asked, ['https://a.example/x', 'https://a.example/y']);
});

test('다른 사이트가 숲나들e 로 넘겨도 거기로는 요청하지 않는다', async () => {
  const { fn, asked } = fakeFetch({ 'https://a.example/': [302, 'https://www.foresttrip.go.kr/main'] });
  assert.deepEqual(await checkLink('https://a.example/', fn), { skipped: 'https://www.foresttrip.go.kr/main', error: null });
  assert.deepEqual(asked, ['https://a.example/']);
});

test('리다이렉트가 끝나지 않으면 오류', async () => {
  const { fn } = fakeFetch({ 'https://a.example/': [302, 'https://a.example/'] });
  await assert.rejects(checkLink('https://a.example/', fn), /리다이렉트/);
});
