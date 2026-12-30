// 이슈 #86 상태값 읽기
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encode, isNewlyOpened } from '../../collector/encode.mjs';

const code = (rsrvtAvail, unknown = new Map()) => encode({ rsrvtAvail }, unknown);

test('주말 추첨은 P, 아직 열리지 않음은 . 로 읽는다', () => {
  const unknown = new Map();
  assert.equal(code('WEEKEND_DRLTS', unknown), 'P');
  assert.equal(code('NOTOPEN', unknown), '.');
  assert.equal(unknown.size, 0);
});

test('모르는 값은 완료가 아니라 정보 없음(.)으로 두고 센다', () => {
  const unknown = new Map();
  assert.equal(code('SOMETHING_NEW', unknown), '.');
  assert.equal(unknown.get('SOMETHING_NEW'), 1);
});

test('추첨·기간 밖에서 예약가능이 된 칸은 새로 열린 자리가 아니다', () => {
  for (const before of ['P', '.', 'A', undefined]) assert.equal(isNewlyOpened(before, 'A'), false, String(before));
  for (const before of ['F', '1', '9']) assert.equal(isNewlyOpened(before, 'A'), true, before);
});
