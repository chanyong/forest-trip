// 이슈 #52: 근처 숙소 안내·광고 자리표시. 제휴 링크·게시자 ID가 없을 때 아무것도 만들어 내지 않는다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { stayLink, adClient, STAY_TEXT, AD_NOTICE } from '../src/lib/monetize.mjs';

test('stayLink: 비었거나 https가 아니면 null, https면 주소 그대로', () => {
  for (const v of [undefined, null, '', '  ', 'javascript:alert(1)', 'http://a.com', 'not a url']) assert.equal(stayLink(v), null);
  assert.equal(stayLink('https://example.com/x'), 'https://example.com/x');
});

test('adClient: ca-pub-숫자 형식만 받는다', () => {
  for (const v of [undefined, '', 'pub-123', 'ca-pub-abc', 'ca-pub-12']) assert.equal(adClient(v), null);
  assert.equal(adClient('ca-pub-1234567890123456'), '1234567890123456' && 'ca-pub-1234567890123456');
});

test('지금은 링크·게시자 ID가 없어서 ads.txt 가 없고, 안내 문구에 금지 표현이 없다', () => {
  assert.equal(existsSync(new URL('../public/ads.txt', import.meta.url)), false, '가짜 pub id 로 ads.txt 를 만들지 않는다');
  assert.doesNotMatch(STAY_TEXT + AD_NOTICE, /최저가|보장|무조건|100%|할인율|수수료율/);
  assert.match(AD_NOTICE, /광고·제휴/);
  const src = readFileSync(new URL('../src/components/StayAd.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /adsbygoogle|pagead2/, '애드센스 스크립트는 승인 전이라 넣지 않는다');
});
