// 이슈 #69: 결과가 적을 때의 대안 칩, 조건에 맞는 객실 요금, 인원 범위. 실행: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { rolldown } from 'rolldown';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const out = join(mkdtempSync(join(tmpdir(), 'alt-')), 'data.mjs');
const b = await rolldown({ input: fileURLToPath(new URL('../src/lib/data.ts', import.meta.url)) });
await b.write({ file: out, format: 'esm' });
const m = await import(pathToFileURL(out).href);

// 2026-12-24(목)부터 16일. 12.25(금)=1, 12.26(토)=2, 다음 주말 1.1(금)=8, 1.2(토)=9
const DAYS = 16;
const readSrc = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const s = (...open) => Array.from({ length: DAYS }, (_, i) => (open.includes(i) ? 'A' : 'F')).join('');
const w = (i) => Array.from({ length: DAYS }, (_, k) => (k === i ? '1' : 'F')).join('');
const room = (id, kind, cap, won, str) => ({ id, kind, cls: '', name: id, cap, area: '', flags: '', maxNights: null, s: str, ...(won ? { pr: [0, won, 0, 0] } : {}) });
const forest = (id, sido, goods) => ({ id, name: `휴양림${id}`, type: '공립', sido, sidoName: '', sigungu: '', lat: null, lng: null, goods });
const mkStatus = (forests) => ({ generatedAt: '2026-12-24T00:00:00Z', start: '20261224', days: DAYS, forests });
const base = m.defaultFilters('2026-12-24', DAYS);

test('compute 는 최근 새로 빈 자리가 있는 객실에 fresh 를 단다', () => {
  const st = mkStatus([forest('N', '1', [room('n1', '01', 4, 1, s(1)), room('n2', '01', 4, 1, s(2))])]);
  const fresh = new Map([['n2', new Map([[2, Date.parse(st.generatedAt)]])]]);
  const [r] = m.compute(st, base, null, { fresh, latestAt: Date.parse(st.generatedAt) });
  assert.deepEqual(r.goods.map((g) => [g.goods.id, g.fresh]), [['n1', false], ['n2', true]]);
});
const WEEKEND = { from: '2026-12-25', to: '2026-12-26', weekend: true };
const cond = (patch) => ({ ...base, ...patch });

// 수도권·숙소·4인·이번 주말에 1곳만 남는 재현 조건의 축소판
const status = mkStatus([
  forest('A', '1', [room('a10', '01', 10, 450000, s(1, 2)), room('a4', '01', 4, 60000, s(5)), room('a4c', '02', 4, 30000, s(5))]),
  forest('B', '1', [room('b4c', '02', 4, 20000, s(1))]), // 야영장만
  forest('C', '1', [room('c4', '01', 4, 80000, s(8))]), // 다음 주말
  forest('G', '1', [room('g4', '01', 4, 80000, s(8))]), // 다음 주말
  forest('D', '1', [room('d5', '01', 5, 90000, w(1))]), // 대기
  forest('E', '2', [room('e6', '01', 6, 100000, s(2))]), // 이웃(강원)
  forest('F', '1', [room('f2', '01', 2, 50000, s(1))]), // 인원 조건을 풀면
  forest('J', '9', [room('j4', '01', 4, 70000, s(1))]), // 제주는 이웃이 아니다
]);
const repro = cond({ ...WEEKEND, sidos: ['1'], kinds: ['01'], people: 4 });
const chips = (st, f) => Object.fromEntries(m.alternatives(st, f, base).map((c) => [c.key, c]));

test('조건 하나씩 풀었을 때의 휴양림 수를 센다', () => {
  assert.equal(m.countForests(status, repro), 1);
  const c = chips(status, repro);
  assert.deepEqual(Object.keys(c), ['kinds', 'weekend', 'neighbor', 'wait', 'people']);
  assert.deepEqual([c.kinds.count, c.kinds.label], [2, '야영장 포함 2곳']);
  assert.deepEqual([c.weekend.count, c.weekend.label], [2, '다음 주말(1.1~1.2) 2곳']);
  assert.deepEqual(c.weekend.patch, { from: '2027-01-01', to: '2027-01-02', weekend: true });
  assert.equal(c.neighbor.count, 2);
  assert.deepEqual(c.neighbor.patch.sidos, ['1', '2', '3', '4']);
  assert.equal(c.wait.label, '대기 가능 포함 2곳');
  assert.equal(c.people.label, '인원 조건 없이 2곳');
  assert.deepEqual(c.people.patch, { people: 0, pmax: 0 });
});

test('칩의 수는 그 조건을 적용한 결과 수와 같다', () => {
  for (const c of m.alternatives(status, repro, base)) assert.equal(m.countForests(status, { ...repro, ...c.patch }), c.count, c.key);
});

test('지금보다 늘지 않는 칩과 0곳 칩은 내지 않는다', () => {
  const only = mkStatus([forest('A', '1', [room('a4', '01', 4, 60000, s(1))])]);
  assert.deepEqual(m.alternatives(only, repro, base), []);
  assert.deepEqual(m.alternatives(mkStatus([]), repro, base), []);
});

test('결과가 3곳 이상이면 칩이 없다', () => {
  const many = mkStatus(['1', '2', '3'].map((i) => forest(i, '1', [room(`r${i}`, '01', 4, 60000, s(1))])).concat(forest('4', '2', [room('r4', '01', 4, 60000, s(1))])));
  assert.deepEqual(m.alternatives(many, repro, base), []);
});

test('다음 주말은 수집 범위를 넘으면 내지 않고, 2일이면 금~토다', () => {
  const st = mkStatus([forest('C', '1', [room('c4', '01', 4, 80000, s(9))])]);
  assert.deepEqual(chips(st, repro).weekend.patch, { from: '2027-01-01', to: '2027-01-02', weekend: true });
  assert.equal(chips(st, cond({ from: '2027-01-08', to: '2027-01-08' })).weekend, undefined);
});

test('이웃 지역 표는 서로 맞물리고 제주는 비어 있다', () => {
  for (const { code } of m.SIDOS) for (const n of m.NEIGHBOR_SIDOS[code]) assert.ok(m.NEIGHBOR_SIDOS[n].includes(code), `${code}-${n}`);
  assert.deepEqual(m.NEIGHBOR_SIDOS['9'], []);
});

test('인원 범위 4~6인: 4·6인실은 들고 3·7인실은 빠진다', () => {
  const f = cond({ people: 4, pmax: 6 });
  const pass = [3, 4, 6, 7].map((cap) => m.goodsPasses(room('r', '01', cap, 0, ''), f));
  assert.deepEqual(pass, [false, true, true, false]);
  assert.equal(m.goodsPasses(room('r', '01', 20, 0, ''), cond({ people: 4 })), true, 'N인 이상은 위가 열려 있다');
});

const urlRoundTrip = (search) => {
  globalThis.location = { search, pathname: '/' };
  const f = m.filtersFromURL(base);
  let url = '';
  globalThis.history = { replaceState: (_s, _t, u) => { url = u; } };
  m.filtersToURL(f, base);
  return { f, url };
};

test('옛 people=N 주소는 그대로 N인 이상이다', () => {
  const { f, url } = urlRoundTrip('?people=4');
  assert.deepEqual([f.people, f.pmax], [4, 0]);
  assert.equal(url, '/?people=4');
});

test('범위는 pmax 로 주소에 남고 다시 읽힌다. 거꾸로 된 범위·엉뚱한 값은 버린다', () => {
  const { f, url } = urlRoundTrip('?people=4&pmax=6');
  assert.deepEqual([f.people, f.pmax], [4, 6]);
  assert.equal(url, '/?people=4&pmax=6');
  assert.equal(urlRoundTrip('?people=4&pmax=2').f.pmax, 0);
  assert.equal(urlRoundTrip('?pmax=abc').f.pmax, 0);
});

const rowOf = (st, f, id) => m.compute(st, f).find((r) => r.forest.id === id);

test('조건이 없으면 요금은 지금처럼 시설별 평균이다', () => {
  assert.deepEqual(rowOf(status, cond(WEEKEND), 'A').prices, [{ kind: '01', won: 255000 }, { kind: '02', won: 30000 }]);
});

test('조건이 있으면 날짜까지 맞는 객실의 최저 요금과 정원, 큰 객실 표시', () => {
  assert.deepEqual(rowOf(status, repro, 'A').prices, [{ kind: '01', won: 450000, cap: 10, from: true, big: true }]);
  // 날짜를 넓히면 4인실(6만원)이 들어온다
  assert.deepEqual(rowOf(status, cond({ kinds: ['01'], people: 4 }), 'A').prices, [{ kind: '01', won: 60000, cap: 4, from: true, big: false }]);
  // 시설 조건만 있어도 객실 기준
  assert.equal(rowOf(status, cond({ kinds: ['01'] }), 'A').prices[0].won, 60000);
  // 맞는 빈 객실이 없으면 요금도 없다
  assert.deepEqual(rowOf(status, repro, 'B').prices, []);
});

test('정원이 요청 인원의 2배 이상이면 큰 객실', () => {
  const big = (cap, people) => m.isBigRoom({ cap }, cond({ people }));
  assert.deepEqual([big(8, 4), big(7, 4), big(20, 0)], [true, false, false]);
});

test('가격순은 화면에 보이는 값으로, 숙소 먼저·야영장만 그다음·요금 없음 맨 뒤', () => {
  const st = mkStatus([
    forest('none', '1', [room('n', '01', 4, 0, s(1))]),
    forest('camp', '1', [room('c', '02', 4, 10000, s(1))]),
    forest('dear', '1', [room('d1', '01', 4, 200000, s(1)), room('d2', '01', 4, 10000, s(5))]),
    forest('cheap', '1', [room('ch1', '01', 4, 90000, s(1)), room('ch2', '01', 4, 900000, s(5))]),
  ]);
  const order = m.compute(st, cond({ ...WEEKEND, people: 4, sort: 'price' })).map((r) => r.forest.id);
  assert.deepEqual(order, ['cheap', 'dear', 'camp', 'none']);
});

test('빈 객실순은 화면의 큰 수(가장 가까운 날의 객실 수)로 줄 세우고, 빠른 보기도 같은 날짜·같은 수', () => {
  const st = mkStatus([
    forest('합계큼', '1', [room('x1', '01', 8, 1, s(1, 2, 3, 4, 5, 6))]),
    forest('가까운날많음', '1', [room('y1', '01', 4, 1, s(3)), room('y2', '01', 10, 1, s(3)), room('y3', '02', 4, 1, s(3))]),
  ]);
  const rows = m.compute(st, { ...base, sort: 'count' });
  assert.deepEqual(rows.map((r) => [r.forest.id, m.nearestRooms(r), r.total]), [['가까운날많음', 3, 3], ['합계큼', 1, 6]]);
  for (const patch of [{}, { from: '2026-12-27' }, { kinds: ['01'], people: 8 }]) {
    const f = { ...base, ...patch, sidos: ['2'], q: '없는 이름' }; // 휴양림을 고르는 조건은 빠른 보기에서 빠진다
    for (const fo of st.forests) {
      const row = m.compute(st, { ...base, ...patch }).find((r) => r.forest.id === fo.id);
      const drawer = m.forestResult(st, fo, f);
      assert.deepEqual([drawer.first, m.nearestRooms(drawer), drawer.total], [row.first, m.nearestRooms(row), row.total], `${fo.id} ${JSON.stringify(patch)}`);
    }
  }
  assert.match(readSrc('components/ForestDrawer.tsx'), /forestResult\(status, f, filters\)/);
  assert.match(readSrc('components/TableView.tsx'), /\{nearestRooms\(r\)\}개/);
});

test('지도 옆 목록의 빈 객실순도 목록과 같은 비교 함수를 쓴다', () => {
  const r = (total, n) => ({ total, first: 0, hitDates: new Map([[0, n]]) });
  assert.deepEqual([r(60, 1), r(3, 3), r(9, 3)].sort(m.byRooms).map((x) => x.total), [9, 3, 60]);
  const map = readSrc('components/MapView.tsx');
  assert.match(map, /count: byRooms,/);
  assert.doesNotMatch(map, /[ab]\.total - [ab]\.total/);
});
