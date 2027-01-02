// 이슈 #68: 첫 화면의 빠른 조건 칩, 이번 주말 칸, 통계 페이지 링크. 실행: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { anyConditionOn, byWeekendRate, changesFilters, hiddenOnCount, quickChips, statsLinks, weekendRange } from '../src/lib/quick.mjs';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// 2026-12-24 는 목요일
const base = { from: '2026-12-24', to: '2027-02-28', weekend: false, sidos: [], people: 0, pmax: 0 };
const chips = (f, b = base) => Object.fromEntries(quickChips(f, b).map((c) => [c.key, c]));

test('이번 주말·다음 주말은 금~토 체크인이다', () => {
  assert.deepEqual(weekendRange(base.from, base.to, 0), { from: '2026-12-25', to: '2026-12-26' });
  assert.deepEqual(weekendRange(base.from, base.to, 1), { from: '2027-01-01', to: '2027-01-02' });
});

test('토요일·일요일에 시작해도 지난 날짜가 들어가지 않는다', () => {
  assert.deepEqual(weekendRange('2026-12-26', base.to, 0), { from: '2026-12-26', to: '2026-12-26' });
  assert.deepEqual(weekendRange('2026-12-27', base.to, 0), { from: '2027-01-01', to: '2027-01-02' });
});

test('수집 기간 끝을 넘지 않는다', () => {
  assert.deepEqual(weekendRange('2026-12-24', '2026-12-25', 0), { from: '2026-12-25', to: '2026-12-25' });
  assert.deepEqual(weekendRange('2026-12-24', '2026-12-26', 1), { from: '2026-12-26', to: '2026-12-26' });
});

test('칩은 넷이고 처음에는 아무것도 눌리지 않았다', () => {
  const list = quickChips(base, base);
  assert.deepEqual(list.map((c) => c.label), ['이번 주말', '다음 주말', '수도권', '4인 이상']);
  assert.ok(list.every((c) => !c.pressed));
});

test('칩을 누르면 조건이 적용되고, 다시 누르면 풀린다', () => {
  for (const key of ['w0', 'w1', 'capital', 'p4']) {
    const on = { ...base, ...chips(base)[key].patch };
    assert.equal(chips(on)[key].pressed, true, key);
    const off = { ...on, ...chips(on)[key].patch };
    assert.deepEqual(off, base, key);
  }
});

test('칩의 조건은 필터 값 그대로다', () => {
  const c = chips(base);
  assert.deepEqual(c.w0.patch, { from: '2026-12-25', to: '2026-12-26', weekend: true });
  assert.deepEqual(c.capital.patch, { sidos: ['1'] });
  assert.deepEqual(c.p4.patch, { people: 4, pmax: 0 });
});

test('필터에서 다르게 고르면 눌림이 풀린다', () => {
  assert.equal(chips({ ...base, sidos: ['1', '2'] }).capital.pressed, false);
  assert.equal(chips({ ...base, people: 6 }).p4.pressed, false);
  assert.equal(chips({ ...base, people: 4, pmax: 6 }).p4.pressed, false);
  assert.equal(chips({ ...base, from: '2026-12-25', to: '2026-12-26' }).w0.pressed, false); // 주말·연휴만이 꺼짐
});

test('바뀌는 값이 없으면 방문 기록을 남기지 않도록 알려 준다', () => {
  assert.equal(changesFilters(base, { sidos: [] }), false);
  assert.equal(changesFilters(base, { weekend: false, people: 0 }), false);
  assert.equal(changesFilters(base, { sidos: ['1'] }), true);
  assert.equal(changesFilters(base, { weekend: true }), true);
});

test('통계 링크는 설정이 꺼지면 없다', () => {
  assert.deepEqual(statsLinks({ enabled: true }).map((l) => l.href), ['/rank/']); // 머리글은 '순위·통계' 하나(#96)
  assert.equal(statsLinks({ enabled: true })[0].label, '순위·통계');
  assert.deepEqual(statsLinks({ enabled: false }), []);
});

const full = {
  ...base, view: 'table', nights: 1, types: [], kinds: [], flags: [], wait: false, mine: false,
  q: '', weRate: '', wdRate: '', sort: 'date',
};

test('접힌 조건 수: 처음에는 0, 켠 항목마다 1씩 센다', () => {
  assert.equal(hiddenOnCount(full, false), 0);
  assert.equal(hiddenOnCount(full, true), 0);
  const on = { nights: 2, weekend: true, wait: true, mine: true, types: ['국립', '공립'], kinds: ['01'], flags: ['d'], wdRate: 'x' };
  for (const [k, v] of Object.entries(on)) assert.equal(hiddenOnCount({ ...full, [k]: v }, false), 1, k);
  assert.equal(hiddenOnCount({ ...full, ...on }, false), 8);
});

test('접힌 조건 수: 인원·검색·주말예약률은 좁은 화면에서만 접혀 있어 그때만 센다', () => {
  for (const patch of [{ people: 4 }, { pmax: 3 }, { q: '산' }, { weRate: 'g70' }]) {
    assert.equal(hiddenOnCount({ ...full, ...patch }, false), 0);
    assert.equal(hiddenOnCount({ ...full, ...patch }, true), 1);
  }
});

test('초기화는 조건이 하나라도 켜지면 보이고, 보기 방식·정렬만 바꾸면 보이지 않는다', () => {
  assert.equal(anyConditionOn(full, full), false);
  assert.equal(anyConditionOn({ ...full, view: 'map', sort: 'name' }, full), false);
  for (const patch of [{ sidos: ['1'] }, { from: '2026-12-25' }, { to: '2026-12-26' }, { people: 4 }, { q: '산' }, { nights: 2 }, { mine: true }, { weRate: 'g70' }]) {
    assert.equal(anyConditionOn({ ...full, ...patch }, full), true, Object.keys(patch)[0]);
  }
});

test('지도의 주말 예약률 순: 높은 곳 먼저, 같으면 빈자리 많은 순, 예약률이 없으면 맨 아래', () => {
  const r = (id, we, total, n = total) => ({ id, rate: { we }, total, first: 0, hitDates: new Map([[0, n]]) }); // n = 가장 가까운 날의 객실 수
  const list = [r('none', null, 900), r('low', 0, 5), r('high', 80, 1), r('tieFew', 40, 60, 1), r('tieMany', 40, 30, 3)];
  assert.deepEqual(list.sort(byWeekendRate).map((x) => x.id), ['high', 'tieMany', 'tieFew', 'low', 'none']);
});

// 홈의 JS 없이 읽히는 본문(HOME_STATIC)을 임시 폴더에 빌드해 본다
function home(t, enabled) {
  const d = fs.mkdtempSync(path.join(tmpdir(), 'quick-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  const dist = path.join(d, 'dist'), conf = path.join(d, 'stats.json');
  fs.mkdirSync(dist);
  fs.writeFileSync(path.join(dist, 'index.html'), '<!--HOME_STATIC-->');
  fs.writeFileSync(path.join(dist, 'faq.html'), '<!--FAQ_JSONLD-->');
  fs.writeFileSync(path.join(dist, 'about.html'), '{{FOREST_COUNT}}');
  fs.writeFileSync(conf, JSON.stringify({ enabled, naverRating: false }));
  execFileSync(process.execPath, [path.join(WEB, 'scripts/build-static.mjs')], {
    env: { ...process.env, SUPGAJA_DIST: dist, SUPGAJA_STATS_FILE: conf }, stdio: 'pipe',
  });
  return fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
}

test('홈 정적 본문: 켜져 있으면 순위·비교표 링크가 있다', (t) => {
  const h = home(t, true);
  assert.match(h, /href="\/rank\/"/);
  assert.match(h, /href="\/stats\/"/);
});

test('홈 정적 본문: 꺼져 있으면 순위·비교표 링크가 없다', (t) => {
  assert.doesNotMatch(home(t, false), /href="\/(rank|stats)\/"/);
});
