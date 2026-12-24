// 이슈 #67: 예약 버튼이 여는 숲나들e 주소 고르기
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { homepageUrl, RESERVE_URL, reserveUrl } from '../src/lib/reserve.mjs';

test('foresttrip.go.kr 과 하위 도메인의 휴양림 주소는 그대로 쓰고 http 는 https 로 바꾼다', () => {
  for (const [input, want] of [
    ['https://www.foresttrip.go.kr/indvz/main.do?hmpgId=ID02030001', 'https://www.foresttrip.go.kr/indvz/main.do?hmpgId=ID02030001'],
    ['http://www.foresttrip.go.kr/0101', 'https://www.foresttrip.go.kr/0101'],
    ['https://snrf.foresttrip.go.kr', 'https://snrf.foresttrip.go.kr/'],
    ['http://abc.foresttrip.go.kr', 'https://abc.foresttrip.go.kr/'],
    ['https://foresttrip.go.kr/x', 'https://foresttrip.go.kr/x'],
  ]) assert.equal(reserveUrl(input), want, input);
});

test('값이 없거나 다른 도메인이거나 읽을 수 없으면 공통 예약 주소', () => {
  for (const input of [
    undefined, null, '', 'abc', '/0101', 'https://example.com/', 'https://evilforesttrip.go.kr/',
    'https://foresttrip.go.kr.example.com/', 'https://example.com/?u=foresttrip.go.kr',
    'javascript:alert(1)', 'ftp://www.foresttrip.go.kr/', 'https://www.foresttrip.go.kr@example.com/',
  ]) assert.equal(reserveUrl(input), RESERVE_URL, String(input));
});

test('수집 데이터의 휴양림 주소는 모두 https 숲나들e 주소가 된다', () => {
  const { forests } = JSON.parse(readFileSync(new URL('../public/data/status.json', import.meta.url), 'utf8'));
  for (const f of forests) assert.match(reserveUrl(f.url), /^https:\/\/([a-z0-9-]+\.)*foresttrip\.go\.kr\//, f.name);
});

// 이슈 #75: 예약 버튼과 같은 곳을 여는 '휴양림 홈페이지' 버튼은 숨긴다
test('휴양림 주소가 숲나들e 계열이면 예약 버튼과 같은 곳이라 홈페이지 주소가 없다(http·끝 빗금 차이 포함)', () => {
  for (const url of ['https://www.foresttrip.go.kr/0101', 'http://www.foresttrip.go.kr/0101', 'https://snrf.foresttrip.go.kr', 'http://SNRF.foresttrip.go.kr:80'])
    assert.equal(homepageUrl(url), null, url);
});

test('예약 버튼이 공통 주소로 가는 휴양림은 홈페이지 주소를 그대로 남긴다', () => {
  for (const url of ['https://example.com/forest', 'http://forest.example.go.kr', 'https://foresttrip.go.kr.example.com/'])
    assert.equal(homepageUrl(url), url, url);
});

test('값이 없거나 웹 주소가 아니면 홈페이지 주소가 없다', () => {
  for (const url of [undefined, null, '', 'abc', 'javascript:alert(1)', 'ftp://example.com/'])
    assert.equal(homepageUrl(url), null, String(url));
});
