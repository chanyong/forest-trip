// 이슈 #87 지난 오픈 시각
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { policyInfo } from '../src/lib/policy.mjs';

const WEEK = { cycle: 'WEEK', day: '4', time: '0900', weeks: 6, lastDay: '20270209' };
const MON = { cycle: 'MON', day: '1', time: '0900', weeks: 0, lastDay: '20270131' };

test('매주: 자료를 받은 뒤 오픈 시각이 지나면 마지막 날과 다음 오픈을 넘긴다', () => {
  const at = '2026-12-29T23:59:00Z'; // 12/30(수) 08:59 KST
  const p = { ...WEEK, lastDay: '20270202' };
  assert.match(policyInfo(p, at).next, /^다음 오픈 12\/30\(수\) 09:00 → 2\/9/);
  const later = policyInfo(p, at, '2026-12-30T00:00:00Z');
  assert.equal(later.lastDay, '2027-02-09');
  assert.match(later.next, /^다음 오픈 1\/6\(수\) 09:00 → 2\/16/);
  assert.match(later.text, /지금은 2\/9\(화\)/);
  assert.equal(policyInfo(p, at, '2027-01-13T00:00:00Z').lastDay, '2027-02-23'); // 세 번 지난 뒤
});

test('매월: 해를 넘겨 다음 회차를 계산한다', () => {
  const at = '2026-12-30T00:00:00Z';
  assert.match(policyInfo(MON, at).next, /^다음 오픈 1\/1\(금\) 09:00 → 2월 28일/);
  const later = policyInfo(MON, at, '2027-01-01T00:00:00Z');
  assert.equal(later.lastDay, '2027-02-28');
  assert.match(later.next, /^다음 오픈 2\/1\(월\) 09:00 → 3월 31일/);
});
