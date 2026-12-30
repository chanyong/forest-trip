// 이슈 #86 다시 계산과 화면 안내
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixLottery } from '../../collector/recount.mjs';
import { miscountNote } from './stats-pages.mjs';

test('다시 계산: 국립 전체에 빈자리·대기가 없는 날의 완료만 추첨으로 바꾼다', () => {
  const forest = (id, type, s) => ({ id, type, goods: [{ kind: '01', s }], booking: {} });
  const status = { start: '20270201', days: 3, forests: [forest('a', '국립', 'FFF'), forest('b', '국립', 'F1A'), forest('c', '공립', 'FFF')] };
  const { status: out, changed } = fixLottery(status);
  assert.equal(changed, 2);
  assert.deepEqual(out.forests.map((f) => f.goods[0].s), ['PFF', 'P1A', 'FFF']);
  assert.deepEqual(status.forests[0].goods[0].s, 'FFF'); // 입력은 그대로
});

test('틀린 칸이 섞인 주에만 안내를 붙인다', () => {
  assert.match(miscountNote([['이 주 자료', { week: '2026-W53', generatedAt: '2026-12-27T17:14:59.283Z' }]]), /아직 열리지 않은 칸 615건/);
  assert.equal(miscountNote([['이 주 자료', { week: '2026-W53', generatedAt: '2027-01-01T00:00:00Z' }]]), '');
});
