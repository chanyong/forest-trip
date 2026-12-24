// 이슈 #67: 예약 버튼이 여는 숲나들e 주소 고르기
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RESERVE_URL, reserveUrl } from '../src/lib/reserve.mjs';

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
