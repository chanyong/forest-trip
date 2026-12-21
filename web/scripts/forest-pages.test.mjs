import test from 'node:test';
import assert from 'node:assert/strict';
import { hasUniqueData, splitForests } from '../src/lib/forest-pages.mjs';

const forest = (id, goods) => ({ id, name: id, goods });
test('객실이 없으면 페이지를 만들지 않는다', () => {
  assert.equal(hasUniqueData(forest('a', [])), false);
  assert.equal(hasUniqueData({ id: 'x' }), false);
});
test('날짜 상태가 모두 정보 없음(.)이면 만들지 않는다', () => {
  assert.equal(hasUniqueData(forest('a', [{ s: '....' }])), false);
});
test('날짜 상태가 하나라도 있으면 만든다(예약완료 F 포함)', () => {
  assert.equal(hasUniqueData(forest('a', [{ s: '..F.' }])), true);
  assert.equal(hasUniqueData(forest('a', [{ s: '....' }, { s: 'A...' }])), true);
});
test('splitForests 는 만들 곳과 건너뛸 곳을 나눈다', () => {
  const { pages, skipped } = splitForests([forest('a', [{ s: 'A' }]), forest('b', [])]);
  assert.deepEqual(pages.map((f) => f.id), ['a']);
  assert.deepEqual(skipped.map((f) => f.id), ['b']);
});
