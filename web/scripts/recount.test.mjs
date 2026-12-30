// 이슈 #86 다시 계산과 화면 안내
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixLottery } from '../../collector/recount.mjs';
import { readFileSync } from 'node:fs';
import { miscountNote, NO_COMPARE } from './stats-pages.mjs';
import { buildWeeklyReport, buildWeeklyPages } from './weekly-report.mjs';
import { buildStatsTable } from './stats-table.mjs';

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

// 가짜 다음 주(W01): 틀린 칸이 섞인 W53 과는 견주지 않고, 틀리지 않은 전주와는 견준다
const w53 = JSON.parse(readFileSync(new URL('../../data/weekly/2026-W53.json', import.meta.url), 'utf8'));
const w01 = {
  ...w53, week: '2027-W01', monday: '2027-01-04', generatedAt: '2027-01-03T17:00:00.000Z',
  forests: w53.forests.map((f) => (f.kinds['01'] ? { ...f, kinds: { ...f.kinds, '01': { ...f.kinds['01'], we: [Math.floor(f.kinds['01'].we[0] / 2), f.kinds['01'].we[1]] } } } : f)),
};
const cleanPrev = { ...w53, generatedAt: '2026-12-28T00:00:00.000Z' }; // 목록에 없는 시각 = 틀리지 않은 자료
const ctx = { site: 'https://supgaja.com', regions: [{ code: '1', slug: 'gyeonggi', name: '경기' }], hasPage: () => true, alertAttr: () => '', rating: false };

test('틀린 지난주와는 주간 리포트·목록·비교표에서 견주지 않는다', () => {
  const report = buildWeeklyReport(w01, w53, ctx).body;
  assert.ok(report.includes(NO_COMPARE));
  assert.doesNotMatch(report, /delta-(up|down)|가장 많이 (오른|내린)|지난주 [\d.]+%에서/);
  const [list] = buildWeeklyPages({ enabled: true, snapshots: [w53, w01], ctx }).pages;
  assert.ok(list.body.includes(NO_COMPARE));
  assert.doesNotMatch(list.body, /지난주 대비/);
  const table = buildStatsTable(w01, [w53, w01], ctx).body;
  assert.ok(table.includes(NO_COMPARE));
  assert.doesNotMatch(table, /data-col="change"|data-preset="down"|delta-(up|down)/);
});

test('틀리지 않은 지난주와는 그대로 견준다', () => {
  assert.match(buildWeeklyReport(w01, cleanPrev, ctx).body, /delta-down/);
  const table = buildStatsTable(w01, [cleanPrev, w01], ctx).body;
  assert.match(table, /data-col="change"/);
  assert.ok(!table.includes(NO_COMPARE));
});
