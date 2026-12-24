// 이슈 #62: 순위 계산(src/lib/rank.mjs). 동률·표본·값 없음·시설 유형 분리·전주 비교.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIN_SAMPLE, MIN_REVIEWS, rank } from '../src/lib/rank.mjs';

const kind = (we, wd = [0, 0], open = [0, 0], price = null) => ({ we, wd, open, price });
const forest = (id, name, kinds, extra = {}) => ({
  id, name, type: '국립', sido: '2', sidoName: '강원', sigungu: '춘천시', fresh: 0, kinds, ...extra,
});
const snap = (forests, monday = '2026-12-21') => ({ monday, forests });
const pick = (r) => r.items.map((x) => [x.rank, x.name, x.value, x.sample]);

test('동률은 같은 순위, 표본 큰 순, 그다음 이름순', () => {
  const s = snap([
    forest('1', '다', { '01': kind([100, 100]) }),
    forest('2', '나', { '01': kind([200, 200]) }),
    forest('3', '라', { '01': kind([100, 200]) }),
    forest('4', '가', { '01': kind([100, 100]) }),
  ]);
  assert.deepEqual(pick(rank(s, { metric: 'weekend', kind: '01' })),
    [[1, '나', 100, 200], [1, '가', 100, 100], [1, '다', 100, 100], [4, '라', 50, 200]]);
});

test('거의 다 찬 곳은 100% 로 올리지 않는다(소수 첫째 자리)', () => {
  const s = snap([forest('1', '가', { '01': kind([755, 756]) }), forest('2', '나', { '01': kind([100, 100]) })]);
  assert.deepEqual(pick(rank(s, { metric: 'weekend', kind: '01' })), [[1, '나', 100, 100], [2, '가', 99.9, 756]]);
});

test('표본 미달·값 없음은 빼고 수를 알려 준다. 그 시설이 없는 곳은 세지 않는다', () => {
  const s = snap([
    forest('1', '가', { '01': kind([99, 99]) }),
    forest('2', '나', { '01': kind([0, 0]) }),
    forest('3', '다', { '01': { open: [0, 0], price: null } }),
    forest('4', '라', {}),
    forest('5', '마', { '01': kind([50, 100]) }),
  ]);
  assert.equal(MIN_SAMPLE, 100);
  const r = rank(s, { metric: 'weekend', kind: '01' });
  assert.deepEqual(pick(r), [[1, '마', 50, 100]]);
  assert.equal(r.excluded, 3);
  const loose = rank(s, { metric: 'weekend', kind: '01', minSample: 1 });
  assert.deepEqual(pick(loose), [[1, '가', 100, 99], [2, '마', 50, 100]]);
  assert.equal(loose.excluded, 2);
});

test('평일 예약률은 평일 칸만 쓴다', () => {
  const s = snap([forest('1', '가', { '01': kind([100, 100], [30, 300]) })]);
  assert.deepEqual(pick(rank(s, { metric: 'weekday', kind: '01' })), [[1, '가', 10, 300]]);
});

test('숙소와 야영장은 섞이지 않는다', () => {
  const s = snap([
    forest('1', '숙', { '01': kind([100, 100], [0, 0], [0, 0], [50000, 40000]) }),
    forest('2', '야', { '02': kind([100, 100], [0, 0], [0, 0], [15000, 10000]) }),
  ]);
  for (const metric of ['weekend', 'price']) {
    assert.deepEqual(rank(s, { metric, kind: '01' }).items.map((x) => x.name), ['숙']);
    assert.deepEqual(rank(s, { metric, kind: '02' }).items.map((x) => x.name), ['야']);
  }
});

test('지역을 주면 그 지역 안에서만 순위를 매긴다', () => {
  const s = snap([
    forest('1', '강', { '01': kind([100, 100]) }),
    forest('2', '충', { '01': kind([50, 100]) }, { sido: '3' }),
    forest('3', '북', { '01': kind([1, 1]) }, { sido: '3' }),
  ]);
  const r = rank(s, { metric: 'weekend', kind: '01', sido: '3' });
  assert.deepEqual(pick(r), [[1, '충', 50, 100]]);
  assert.equal(r.excluded, 1);
});

test('이번 주말에 자리가 있는 곳만 예약률 순', () => {
  const s = snap([
    forest('1', '꽉', { '01': kind([100, 100], [0, 0], [0, 5]) }),
    forest('2', '남', { '01': kind([90, 100], [0, 0], [2, 0]) }),
  ]);
  const r = rank(s, { metric: 'open', kind: '01' });
  assert.deepEqual(r.items.map((x) => [x.name, x.value, x.open]), [['남', 90, 2]]);
  assert.equal(r.excluded, 0);
});

test('요금은 평균이 낮은 순. 표본 기준을 걸지 않고, 요금이 없으면 뺀다', () => {
  const s = snap([
    forest('1', '비', { '01': kind([0, 0], [0, 0], [0, 0], [80000, 70000]) }),
    forest('2', '싼', { '01': kind([3, 5], [0, 0], [0, 0], [40000, 30000]) }),
    forest('3', '무', { '01': kind([100, 100]) }),
  ]);
  const r = rank(s, { metric: 'price', kind: '01' });
  assert.deepEqual(pick(r), [[1, '싼', 40000, 5], [2, '비', 80000, 0]]);
  assert.equal(r.items[0].min, 30000);
  assert.equal(r.excluded, 1);
});

test('새로 빈 자리는 많은 순, 0건은 뺀다', () => {
  const s = snap([
    forest('1', '가', { '01': kind([1, 10], [1, 20]) }, { fresh: 3 }),
    forest('2', '나', { '01': kind([1, 50], [1, 50]), '02': kind([0, 10], [0, 10]) }, { fresh: 3 }),
    forest('3', '다', { '01': kind([1, 10]) }),
  ]);
  assert.deepEqual(pick(rank(s, { metric: 'fresh' })), [[1, '나', 3, 120], [1, '가', 3, 30]]);
});

test('전주 대비 오른 곳·내린 곳', () => {
  const prev = snap([
    forest('1', '올', { '01': kind([50, 100], [50, 100]) }),
    forest('2', '내', { '01': kind([80, 100]) }),
    forest('3', '같', { '01': kind([70, 100]) }),
    forest('4', '적', { '01': kind([1, 50]) }),
  ], '2026-12-14');
  const cur = snap([
    forest('1', '올', { '01': kind([75, 100], [40, 100]) }),
    forest('2', '내', { '01': kind([60, 100]) }),
    forest('3', '같', { '01': kind([70, 100]) }),
    forest('4', '적', { '01': kind([100, 100]) }),
    forest('5', '새', { '01': kind([100, 100]) }),
  ]);
  const up = rank(cur, { metric: 'up', kind: '01', prev });
  assert.deepEqual(up.items.map((x) => [x.rank, x.name, x.value, x.from, x.to]), [[1, '올', 25, 50, 75]]);
  assert.equal(up.excluded, 2);
  assert.deepEqual(rank(cur, { metric: 'down', kind: '01', prev }).items.map((x) => [x.name, x.value]), [['내', -20]]);
  assert.deepEqual(rank(cur, { metric: 'down', kind: '01', day: 'wd', prev }).items.map((x) => [x.name, x.value]), [['올', -10]]);
});

test('이전 주가 없거나 바로 전주가 아니면 빈 결과', () => {
  const cur = snap([forest('1', '가', { '01': kind([75, 100]) })]);
  const old = snap([forest('1', '가', { '01': kind([50, 100]) })], '2026-12-07');
  for (const prev of [undefined, null, old]) {
    assert.deepEqual(rank(cur, { metric: 'up', kind: '01', prev }), { items: [], excluded: 0 });
  }
});

test('별점은 방문자 리뷰 100건 이상인 곳 안에서 높은 순', () => {
  assert.equal(MIN_REVIEWS, 100);
  const s = snap([
    forest('1', '가', {}, { naver: [4.5, 100, 9] }),
    forest('2', '나', {}, { naver: [4.9, 99, 9] }),   // 리뷰 부족
    forest('3', '다', {}, { naver: [null, 500, 9] }), // 별점 없음
    forest('4', '라', {}, { naver: [4.5, 300, 9] }),
    forest('5', '마', {}, { naver: null }),            // 네이버 연결 없음: 세지 않는다
    forest('6', '바', {}, { naver: [4.61, 150, 9] }),
    forest('7', '사', {}),                             // 옛 스냅샷(naver 없음)
  ]);
  const got = rank(s, { metric: 'rating' });
  assert.deepEqual(pick(got), [[1, '바', 4.61, 150], [2, '라', 4.5, 300], [2, '가', 4.5, 100]]);
  assert.equal(got.excluded, 2);
  assert.deepEqual(pick(rank(s, { metric: 'rating', minSample: 0 }))[0], [1, '나', 4.9, 99]);
});

test('모르는 순위 이름이나 빠진 시설 유형은 오류', () => {
  assert.throws(() => rank(snap([]), { metric: 'x', kind: '01' }));
  assert.throws(() => rank(snap([]), { metric: 'weekend' }));
});
