// 이슈 #62: 주간 스냅샷(collector/weekly.mjs). 숲나들e 요청 없이 작은 status 로 검사한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { isoWeek, buildWeekly, writeWeekly, recordWeekly } from '../../collector/weekly.mjs';

const tmp = (t) => {
  const d = mkdtempSync(path.join(tmpdir(), 'weekly-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  return d;
};

// 2026-12-21(월)부터 14일. 금·토 체크인: 12/25·26, 1/1·2 (12/24·12/31 은 다음 날이 공휴일이지만 금·토가 아니다)
const room = (id, kind, s, pr) => ({ id, kind, s, ...(pr ? { pr: [0, pr, 0, 0] } : {}) });
const status = {
  generatedAt: '2026-12-20T16:00:00.000Z', // KST 12/21(월) 01:00
  start: '20261221', days: 14,
  forests: [
    {
      id: '1', name: '가', type: '국립', sido: '2', sidoName: '강원', sigungu: '춘천시',
      booking: { '01': { we: [3, 4], wd: [1, 20] } },
      goods: [
        room('a', '01', 'AAAAAAAAAAAAAA', 70000),
        room('b', '01', 'FFFFAFFFFFFAFF', 80100),
        room('c', '01', 'FFFFFFFFFFFFFF'),
      ],
    },
    { id: '2', name: '나', type: '공립', sido: '3', sidoName: '충북', sigungu: '제천시', booking: {}, goods: [] },
  ],
};
const changes = [{ forest: '1' }, { forest: '1' }, { forest: '9' }];

test('주 키는 KST 월요일 00:00 에 바뀐다', () => {
  assert.deepEqual(isoWeek('2026-12-20T14:59:59Z'), { week: '2026-W51', monday: '2026-12-14' });
  assert.deepEqual(isoWeek('2026-12-20T15:00:00Z'), { week: '2026-W52', monday: '2026-12-21' });
});

test('연말·연초 ISO 주', () => {
  assert.deepEqual(isoWeek('2026-12-31T03:00:00Z'), { week: '2026-W53', monday: '2026-12-28' });
  assert.equal(isoWeek('2027-01-03T03:00:00Z').week, '2026-W53');
  assert.deepEqual(isoWeek('2027-01-04T03:00:00Z'), { week: '2027-W01', monday: '2027-01-04' });
});

test('리포트에 필요한 값을 담는다', () => {
  const w = buildWeekly(status, changes);
  assert.equal(w.week, '2026-W52');
  assert.equal(w.monday, '2026-12-21');
  assert.equal(w.generatedAt, status.generatedAt);
  assert.equal(w.start, '2026-12-21');
  assert.equal(w.days, 14);
  assert.deepEqual(w.weekends, { this: ['2026-12-25', '2026-12-26'], next: ['2027-01-01', '2027-01-02'] });
  const [a, b] = w.forests;
  assert.deepEqual(a, {
    id: '1', name: '가', type: '국립', sido: '2', sidoName: '강원', sigungu: '춘천시', fresh: 2, naver: null,
    // 이번 주말(4·5번 칸): a 2칸 + b 1칸. 다음 주말(11·12번 칸): a 2칸 + b 1칸
    kinds: { '01': { we: [3, 4], wd: [1, 20], open: [3, 3], price: [75100, 70000] } },
  });
  assert.deepEqual(b.kinds, {});
  assert.equal(b.fresh, 0);
});

test('요금이 없는 시설 유형은 price 가 null 이고 숙소와 섞지 않는다', () => {
  const f = { ...status.forests[0], goods: [room('a', '01', 'A', 90000), room('t', '02', 'A')] };
  const w = buildWeekly({ ...status, forests: [f] }, []);
  assert.deepEqual(w.forests[0].kinds['01'].price, [90000, 90000]);
  assert.equal(w.forests[0].kinds['02'].price, null);
});

test('이번 주말은 수집 자료의 첫 날짜 뒤만 담는다(토요일에는 그날만)', () => {
  const s = { ...status, start: '20261226', days: 9, forests: [{ ...status.forests[0], goods: [room('a', '01', 'AAAAAAAAA')] }] };
  assert.deepEqual(buildWeekly(s, []).weekends, { this: ['2026-12-26'], next: ['2027-01-01', '2027-01-02'] });
});

test('이번 주 파일이 없으면 만들고, 있으면 덮지 않는다', async (t) => {
  const dir = path.join(tmp(t), 'weekly');
  assert.equal(await writeWeekly(dir, status, changes), '2026-W52');
  const file = path.join(dir, '2026-W52.json');
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).forests.length, 2);
  writeFileSync(file, 'keep');
  assert.equal(await writeWeekly(dir, status, changes), null);
  assert.equal(readFileSync(file, 'utf8'), 'keep');
  assert.equal(await writeWeekly(dir, { ...status, generatedAt: '2026-12-28T00:00:00Z' }, []), '2026-W53');
  assert.deepEqual(readdirSync(dir).sort(), ['2026-W52.json', '2026-W53.json']);
});

test('기록이 실패해도 recordWeekly 는 던지지 않는다', async (t) => {
  const notDir = path.join(tmp(t), 'file');
  writeFileSync(notDir, 'x');
  const errors = [];
  t.mock.method(console, 'error', (...a) => errors.push(a.join(' ')));
  assert.equal(await recordWeekly(notDir, status, []), null);
  assert.equal(await recordWeekly(notDir, null, []), null);
  assert.equal(errors.length, 2);
  assert.match(errors[0], /주간 스냅샷 실패\(수집은 계속\)/);
});

test('네이버 별점·리뷰 수와 기준일을 담는다(이슈 #61 대표 결정)', () => {
  const st = structuredClone(status);
  st.forests[0].naver = { id: 'x', v: 281, b: 366, s: 4.48 };
  st.forests[1].naver = { id: 'y', v: 660, b: 461, s: null };
  const w = buildWeekly(st, [], { naverAt: '2026-10-26' });
  assert.equal(w.naverAt, '2026-10-26');
  assert.equal('requests' in w, false);
  assert.deepEqual(w.forests.map((f) => f.naver), [[4.48, 281, 366], [null, 660, 461]]);
  assert.equal(buildWeekly(status, []).forests[0].naver, null);
});

test('요청 실패가 많은 회차는 그 주 스냅샷으로 굳히지 않는다', async (t) => {
  const dir = tmp(t);
  const errors = [];
  t.mock.method(console, 'error', (...a) => errors.push(a.join(' ')));
  // 실패 6% → 쓰지 않고 다음 수집에 맡긴다
  assert.equal(await recordWeekly(dir, status, [], { ok: 94, fail: 6 }), null);
  assert.deepEqual(readdirSync(dir), []);
  assert.match(errors[0], /요청 실패 6\/100/);
  // 실패 5% 이하 → 쓰고, 요청 수를 파일에 남긴다
  const week = await recordWeekly(dir, status, [], { ok: 95, fail: 5 });
  assert.deepEqual(JSON.parse(readFileSync(path.join(dir, `${week}.json`), 'utf8')).requests, [95, 5]);
});

test('수집기가 호출하고 워크플로가 커밋한다', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  // 휴양림 수를 제한한 시험 실행은 그 주 스냅샷을 굳히지 않는다
  assert.match(read('../../collector/crawl.mjs'), /if \(!LIMIT_FORESTS\) await recordWeekly\(WEEKLY_DIR, status, items, \{ ok, fail, naverAt \}\);/);
  assert.match(read('../../.github/workflows/crawl.yml'), /\[ -d data\/weekly \] && git add data\/weekly \|\| true/);
});
