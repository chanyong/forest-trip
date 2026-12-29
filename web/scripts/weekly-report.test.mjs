// 이슈 #63: 주간 리포트(/weekly/)와 통계 페이지 공용 모듈. 작은 스냅샷 꼴 자료로 검사한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rank } from '../src/lib/rank.mjs';
import { similarity } from './similarity.mjs';
import { statsEnabled, ratingEnabled, readWeekly } from './stats-pages.mjs';
import { weekName, buildWeeklyReport, buildWeeklyPages, weekMedian, medianChange } from './weekly-report.mjs';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = (t) => {
  const d = fs.mkdtempSync(path.join(tmpdir(), 'weekly-report-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
};

const REGIONS = [
  { code: '1', slug: 'gyeonggi', name: '경기·서울·인천' },
  { code: '2', slug: 'gangwon', name: '강원' },
  { code: '3', slug: 'chungbuk', name: '충북' },
];
const CTX = { site: 'https://supgaja.com', regions: REGIONS, hasPage: (id) => id !== 'F03', alertAttr: (o) => JSON.stringify(o).replace(/"/g, '&quot;') };

// n번째 휴양림. 주말 예약률 = booked/200
const forest = (n, { booked = 100 - n, kind = '01', fresh = n, sido = String((n % 3) + 1), price = [50000 + n * 1000, 40000 + n * 1000], open = [n % 2, 0], we = 200 } = {}) => ({
  id: `F${String(n).padStart(2, '0')}`, name: `시험${String(n).padStart(2, '0')}휴양림`, type: '국립', sido, sidoName: '강원', sigungu: '춘천시', fresh,
  kinds: { [kind]: { we: [booked, we], wd: [Math.floor(booked / 2), 400], open, price } },
});
const snapshot = (monday, forests, extra = {}) => ({
  week: extra.week || '2026-W52', monday, generatedAt: `${monday}T00:30:00.000Z`, start: monday, days: 90,
  weekends: { this: ['2026-12-25', '2026-12-26'], next: ['2027-01-01', '2027-01-02'] },
  changes: { total: 2000, since: '2026-12-23T03:34:53.000Z' }, forests, ...extra,
});
const base = () => [
  ...Array.from({ length: 24 }, (_, i) => forest(i + 1, { booked: 190 - (i + 1) * 3 })),
  forest(25, { we: 40, booked: 40 }), // 표본 미달
];

const section = (html, key) => (html.match(new RegExp(`<section data-sec="${key}">[\\s\\S]*?</section>`)) || [''])[0];
const rows = (html) => [...html.matchAll(/<tr data-id="([^"]+)"><td>(\d+)<\/td>[\s\S]*?<td class="val">([\s\S]*?)<\/td>/g)].map((m) => ({ id: m[1], rank: +m[2], value: m[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }));
const expected = (snap, opts, fmt, top = 10) => rank(snap, opts).items.filter((r) => r.rank <= top).map((r) => ({ id: r.id, rank: r.rank, value: fmt(r) }));
const won = (n) => `${n.toLocaleString('en-US')}원`;
const textOf = (html) => html.replace(/<section class="stats-notice">[\s\S]*?<\/section>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

test('주차 이름: 그 주 목요일이 속한 달의 몇 번째 목요일인지', () => {
  assert.equal(weekName('2026-12-21'), '12월 4주차');
  assert.equal(weekName('2026-12-28'), '12월 5주차');
  assert.equal(weekName('2027-01-04'), '1월 1주차');
  assert.equal(weekName('2026-11-30'), '12월 1주차', '월요일이 지난달이어도 목요일의 달');
  assert.equal(weekName('2027-03-29'), '4월 1주차');
  assert.equal(weekName('2027-04-26'), '4월 5주차');
});

test('제목·기준 시각·조회 기간', () => {
  const r = buildWeeklyReport(snapshot('2026-12-21', base(), { generatedAt: '2026-12-23T22:37:07.906Z' }), null, CTX);
  assert.equal(r.urlPath, '/weekly/2026-W52/');
  assert.equal(r.h1, '12월 4주차 자연휴양림 주말 예약률 순위 (12/24 기준)');
  assert.match(r.title, /^12월 4주차 .*\(12\/24 기준\) · 숲가자$/);
  const firstLine = textOf(r.body.split('</h1>')[1].split('</p>')[0]);
  assert.match(firstLine, /2026년 12월 24일 07:37\(KST\)/);
  assert.match(firstLine, /2026-12-21 ~ 2027-03-20/);
});

test('표의 순위와 값은 rank() 결과와 같다', () => {
  const snap = snapshot('2026-12-21', base());
  const { body } = buildWeeklyReport(snap, null, CTX);
  const pct = (r) => `${r.value}%`;
  assert.deepEqual(rows(section(body, 'weekend')), expected(snap, { metric: 'weekend', kind: '01' }, pct));
  assert.deepEqual(rows(section(body, 'weekday')), expected(snap, { metric: 'weekday', kind: '01' }, pct));
  assert.deepEqual(rows(section(body, 'open')), expected(snap, { metric: 'open', kind: '01' }, (r) => `${r.value}% 남은 자리 ${r.open}건`));
  assert.deepEqual(rows(section(body, 'price')), expected(snap, { metric: 'price', kind: '01', minSample: 1 }, (r) => `평균 ${won(r.value)} 최저 ${won(r.min)}`));
  assert.deepEqual(rows(section(body, 'fresh')), expected(snap, { metric: 'fresh' }, (r) => `${r.value}건`));
  const top3 = [...section(body, 'region').matchAll(/<li data-id="([^"]+)" data-rank="(\d+)">[\s\S]*?<span class="val">([\d.]+%)/g)].map((m) => ({ id: m[1], rank: +m[2], value: m[3] }));
  assert.deepEqual(top3, REGIONS.flatMap((g) => expected(snap, { metric: 'weekend', kind: '01', sido: g.code }, pct, 3)));
  assert.equal(section(body, 'region').match(/<table/g).length, 1, '지역별 상위 3은 한 표');
  assert.match(textOf(section(body, 'open')), /남은 자리/);
  assert.match(textOf(section(body, 'price')), /비수기 주말 1박/);
  assert.match(body, /뺀 곳: 휴양림 1곳\(주말 받는 칸 100개 미만 1곳, 숙소 예약 자료 없음 0곳\)/);
});

test('100% 가 여럿이면 곳 수로 묶어 먼저 보여 준다', () => {
  const snap = snapshot('2026-12-21', [...Array.from({ length: 4 }, (_, i) => forest(i + 1, { booked: 200 })), ...Array.from({ length: 12 }, (_, i) => forest(i + 5, { booked: 150 - i }))]);
  const sec = section(buildWeeklyReport(snap, null, CTX).body, 'weekend');
  assert.match(sec, /예약률 100%: 4곳/);
  assert.ok(sec.indexOf('예약률 100%: 4곳') < sec.indexOf('<table'));
  const t = rows(sec);
  // 묶은 곳 다음 10곳을 표에 싣는다(묶음 때문에 표가 한두 줄로 줄지 않게)
  assert.deepEqual(t.map((r) => r.rank), [5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  for (const id of ['F01', 'F02', 'F03', 'F04']) assert.ok(sec.includes(`forest=${id}`), id);
});

test('동률이 많으면 표는 20줄에서 줄이고 남은 수를 적는다', () => {
  const snap = snapshot('2026-12-21', Array.from({ length: 30 }, (_, i) => forest(i + 1, { booked: 120 })));
  const sec = section(buildWeeklyReport(snap, null, CTX).body, 'weekend');
  assert.equal(rows(sec).length, 20);
  assert.match(sec, /10곳을 더/);
});

test('휴양림 페이지가 있는 곳만 /forest/ 링크, 모든 행에 빈자리 보기', () => {
  const { body } = buildWeeklyReport(snapshot('2026-12-21', base()), null, CTX);
  assert.match(body, /href="\/forest\/F01"/);
  assert.doesNotMatch(body, /href="\/forest\/F03"/);
  assert.match(body, /href="\/\?forest=F03"[^>]*>빈자리 보기/);
});

test('새로 빈 자리는 담긴 시작 시각으로 적고 72시간이라고 쓰지 않는다', () => {
  const r = buildWeeklyReport(snapshot('2026-12-21', base()), null, CTX);
  assert.match(textOf(section(r.body, 'fresh')), /12\/23 12:34 이후/);
  assert.match(textOf(section(r.body, 'fresh')), /2,000건/);
  assert.doesNotMatch(r.body + r.description, /72시간/);
});

test('단정·공식 표현, 내부 용어가 없다', () => {
  const s = snapshot('2026-12-21', base());
  const r = buildWeeklyReport(s, snapshot('2026-12-14', base(), { week: '2026-W51' }), CTX);
  const all = textOf(r.body) + r.body.match(/<section class="stats-notice">[\s\S]*?<\/section>/)[0] + r.description + r.title;
  assert.doesNotMatch(all, /인기|최고|가장 좋|(?<!비)공식 |metric|sample|표본/);
  assert.match(all, /\(대기 \+ 예약완료\) ÷ \(예약가능 \+ 대기 \+ 예약완료\)/);
  assert.match(all, /지난 기간의 실적이 아닙니다/);
  assert.match(all, /비공식/);
});

test('전주 대비 구역은 한 주 전 스냅샷이 있을 때만', () => {
  const now = snapshot('2026-12-21', base());
  const before = snapshot('2026-12-14', base().map((f, i) => ({ ...f, kinds: { '01': { ...f.kinds['01'], we: [f.kinds['01'].we[0] + (i % 2 ? 12 : -12) - i % 5, f.kinds['01'].we[1]] } } })), { week: '2026-W51' });
  assert.equal(section(buildWeeklyReport(now, null, CTX).body, 'change'), '');
  assert.equal(section(buildWeeklyReport(now, snapshot('2026-12-07', base()), CTX).body, 'change'), '', '두 주 전은 전주가 아니다');
  const sec = section(buildWeeklyReport(now, before, CTX).body, 'change');
  const ids = (metric) => rank(now, { metric, kind: '01', prev: before }).items.filter((x) => x.rank <= 5).slice(0, 10).map((x) => x.id);
  assert.ok(ids('up').length && ids('down').length);
  assert.deepEqual(rows(sec).map((x) => x.id), [...ids('up'), ...ids('down')]);
});

test('요점: 전국 가운데 값과 전주 대비는 두 스냅샷에서 계산하고, 전주가 없으면 견주지 않는다', () => {
  const make = (monday, booked, extra) => snapshot(monday, booked.map((b, i) => forest(i + 1, { booked: b })), extra);
  const now = make('2026-12-21', [180, 100, 60, 40]); // 90, 50, 30, 20 → 40%
  const before = make('2026-12-14', [180, 90, 50, 40], { week: '2026-W51' }); // 90, 45, 25, 20 → 35%
  assert.equal(weekMedian(now), 40);
  assert.deepEqual(medianChange(now, before), { now: 40, before: 35, diff: 5 });
  assert.deepEqual(medianChange(now, null), { now: 40, before: null, diff: null });
  assert.deepEqual(medianChange(now, make('2026-12-07', [1])), { now: 40, before: null, diff: null });
  const points = (prev) => textOf(section(buildWeeklyReport(now, prev, CTX).body, 'points'));
  assert.match(points(before), /가운데 값 40% 지난주 35%에서 \+5%p/);
  assert.match(points(before), /가장 많이 오른 곳 \+5%p/);
  assert.match(points(null), /가운데 값 40% 지난주 자료가 없어/);
  assert.doesNotMatch(points(null), /오른 곳|내린 곳/);
});

test('순서는 요점 → 갈 수 있는 곳 → 오른 곳·내린 곳 → 순위, 표는 5곳만 펼쳐 둔다', () => {
  const now = snapshot('2026-12-21', base());
  const before = snapshot('2026-12-14', base().map((f) => ({ ...f, kinds: { '01': { ...f.kinds['01'], we: [f.kinds['01'].we[0] - 10, 200] } } })), { week: '2026-W51' });
  const { body } = buildWeeklyReport(now, before, CTX);
  const at = ['points', 'open', 'change', 'weekend', 'region'].map((k) => body.indexOf(`data-sec="${k}"`));
  assert.ok(at.every((x) => x > 0), String(at));
  assert.deepEqual([...at].sort((a, b) => a - b), at);
  const weekend = section(body, 'weekend');
  assert.equal(rows(weekend.split('<details')[0]).length, 5);
  assert.equal(rows(weekend).length, 10);
  assert.match(body, /href="\/weekly\/2026-W51\/">← 12월 3주차/);
});

test('야영장 구역은 집계 기준을 채운 곳이 10곳 이상일 때만', () => {
  const camps = (n) => Array.from({ length: n }, (_, i) => forest(40 + i, { kind: '02' }));
  assert.equal(section(buildWeeklyReport(snapshot('2026-12-21', [...base(), ...camps(9)]), null, CTX).body, 'camp'), '');
  assert.equal(rows(section(buildWeeklyReport(snapshot('2026-12-21', [...base(), ...camps(10)]), null, CTX).body, 'camp')).length, 10);
});

test('구조 정보: BreadcrumbList 와 첫 구역의 ItemList', () => {
  const r = buildWeeklyReport(snapshot('2026-12-21', base()), null, CTX);
  assert.deepEqual(r.jsonld.map((x) => x['@type']), ['BreadcrumbList', 'ItemList']);
  assert.equal(r.jsonld[1].itemListElement.length, rows(section(r.body, 'weekend')).length);
  assert.equal(r.jsonld[1].itemListElement[0].url, 'https://supgaja.com/forest/F01');
});

test('이전 주 페이지와 본문(공통 안내문 제외)이 다르다', () => {
  const a = buildWeeklyReport(snapshot('2026-12-21', base()), null, CTX);
  const other = Array.from({ length: 24 }, (_, i) => forest(24 - i, { booked: 60 + i * 5, fresh: 40 - i, price: [90000 - i * 700, 60000 - i * 500] }));
  const b = buildWeeklyReport(snapshot('2026-12-14', other, { week: '2026-W51' }), null, CTX);
  const s = similarity(textOf(a.body), textOf(b.body));
  assert.ok(s < 0.7, `유사도 ${s.toFixed(2)}`);
});

test('목록·링크·llms 줄: 최신이 위, 지난 주도 만든다. 꺼져 있거나 스냅샷이 없으면 모두 비어 있다', () => {
  const snaps = [snapshot('2026-12-14', base(), { week: '2026-W51' }), snapshot('2026-12-21', base())];
  const on = buildWeeklyPages({ enabled: true, snapshots: snaps, ctx: CTX });
  assert.deepEqual(on.pages.map((p) => p.urlPath), ['/weekly/', '/weekly/2026-W52/', '/weekly/2026-W51/']);
  const list = on.pages[0].body;
  assert.ok(list.indexOf('/weekly/2026-W52/') < list.indexOf('/weekly/2026-W51/'));
  assert.match(on.linkHtml, /href="\/weekly\/2026-W52\/"/);
  assert.equal(on.guides[0].path, '/weekly/');
  for (const off of [buildWeeklyPages({ enabled: false, snapshots: snaps, ctx: CTX }), buildWeeklyPages({ enabled: true, snapshots: [], ctx: CTX })]) {
    assert.deepEqual(off, { pages: [], linkHtml: '', guides: [] });
  }
});

test('설정 읽기와 스냅샷 폴더 읽기', (t) => {
  const d = tmp(t);
  const conf = path.join(d, 'c.json');
  fs.writeFileSync(conf, '{"enabled": false}');
  assert.equal(statsEnabled(conf), false);
  assert.equal(statsEnabled(), JSON.parse(fs.readFileSync(path.join(WEB, 'src/lib/stats-pages.json'), 'utf8')).enabled);
  assert.deepEqual(readWeekly(path.join(d, 'none')), []);
  const w = path.join(d, 'w');
  fs.mkdirSync(w);
  assert.deepEqual(readWeekly(w), []);
  fs.writeFileSync(path.join(w, '2027-W01.json'), JSON.stringify({ week: '2027-W01' }));
  fs.writeFileSync(path.join(w, '2026-W53.json'), JSON.stringify({ week: '2026-W53' }));
  fs.writeFileSync(path.join(w, '2026-W52.json'), '{깨진 파일');
  fs.writeFileSync(path.join(w, 'note.txt'), 'x');
  assert.deepEqual(readWeekly(w).map((s) => s.week), ['2026-W53', '2027-W01']);
});

// 네이버 별점: 리뷰 100건 미만인 F01 은 빠진다
const rated = () => snapshot('2026-12-21', base().map((f, i) => ({ ...f, naver: [Math.round((4 + (i % 7) / 10) * 100) / 100, i ? 100 + i : 99, 3] })), { naverAt: '2026-10-26' });
const RATING_WORDS = /별점|네이버/;

test('네이버 별점 구역: 값·순위는 rank() 와 같고 출처·기준일·조건·대상 곳 수를 적는다', () => {
  const snap = rated();
  const sec = section(buildWeeklyReport(snap, null, { ...CTX, rating: true }).body, 'rating');
  const want = rank(snap, { metric: 'rating' }).items.filter((r) => r.rank <= 10).slice(0, 20).map((r) => ({ id: r.id, rank: r.rank, value: String(r.value.toFixed(2)) }));
  assert.ok(want.length >= 10 && !want.some((r) => r.id === 'F01'));
  assert.deepEqual(rows(sec), want);
  const text = textOf(sec);
  assert.match(text, /네이버 별점 상위 10/);
  assert.match(text, /네이버 지도 방문자 리뷰 기준/);
  assert.match(text, /2026-10-26 기준/);
  assert.match(text, /방문자 리뷰 100건 이상인 24곳 안에서/);
  assert.match(text, /방문자 리뷰 수/);
  assert.doesNotMatch(sec, /naver\.com|naver\.me/);
});

test('네이버 별점 구역: 설정을 끄거나 옛 스냅샷이면 별점·네이버가 어디에도 없다', () => {
  const { naverAt, ...old } = rated();
  const none = snapshot('2026-12-21', base(), { naverAt });
  for (const [snap, ctx] of [[rated(), { ...CTX, rating: false }], [old, { ...CTX, rating: true }], [none, { ...CTX, rating: true }]]) {
    const r = buildWeeklyReport(snap, null, ctx);
    assert.equal(section(r.body, 'rating'), '');
    assert.doesNotMatch(r.body + r.description + r.title + JSON.stringify(r.jsonld), RATING_WORDS);
  }
});

test('별점 스위치는 통계 스위치와 별개이고, 통계가 꺼지면 함께 꺼진다', (t) => {
  const conf = path.join(tmp(t), 'c.json');
  for (const [c, want] of [[{ enabled: true, naverRating: true }, true], [{ enabled: true, naverRating: false }, false], [{ enabled: false, naverRating: true }, false], [{ enabled: true }, false]]) {
    fs.writeFileSync(conf, JSON.stringify(c));
    assert.equal(ratingEnabled(conf), want, JSON.stringify(c));
  }
});

test('빌드: naverRating 이 false 면 주간 리포트에 별점·네이버가 없고 나머지는 남는다', (t) => {
  const on = build(t, { enabled: true, snapshots: [rated()] });
  assert.match(on.read('weekly/2026-W52/index.html'), /네이버 별점 상위 10/);
  const off = build(t, { enabled: true, naverRating: false, snapshots: [rated()] });
  const html = off.read('weekly/2026-W52/index.html');
  assert.doesNotMatch(html, RATING_WORDS);
  assert.match(html, /data-sec="weekend"/);
});

// 실제 build-static.mjs 를 임시 폴더로 돌려 설정·스냅샷에 따른 결과물을 본다
function build(t, { enabled, snapshots, naverRating = true }) {
  const d = tmp(t);
  const dist = path.join(d, 'dist'), weekly = path.join(d, 'weekly'), conf = path.join(d, 'stats.json');
  fs.mkdirSync(dist);
  fs.mkdirSync(weekly);
  fs.writeFileSync(path.join(dist, 'index.html'), '<!--HOME_STATIC-->');
  fs.writeFileSync(path.join(dist, 'faq.html'), '<!--FAQ_JSONLD-->');
  fs.writeFileSync(path.join(dist, 'about.html'), '{{FOREST_COUNT}}');
  for (const s of snapshots) fs.writeFileSync(path.join(weekly, `${s.week}.json`), JSON.stringify(s));
  fs.writeFileSync(conf, JSON.stringify({ enabled, naverRating }));
  execFileSync(process.execPath, [path.join(WEB, 'scripts/build-static.mjs')], {
    env: { ...process.env, SUPGAJA_DIST: dist, SUPGAJA_WEEKLY_DIR: weekly, SUPGAJA_STATS_FILE: conf }, stdio: 'pipe',
  });
  const read = (f) => fs.readFileSync(path.join(dist, f), 'utf8');
  return {
    has: (f) => fs.existsSync(path.join(dist, f)), read,
    all: ['sitemap.xml', 'llms.txt', 'insights/index.html', 'vacancy/all/this-weekend/index.html'].map(read),
  };
}

test('빌드: 켜져 있으면 페이지·sitemap·llms·내부 링크가 생긴다', (t) => {
  const b = build(t, { enabled: true, snapshots: [snapshot('2026-12-21', base())] });
  assert.ok(b.has('weekly/index.html'));
  assert.match(b.read('weekly/2026-W52/index.html'), /<link rel="canonical" href="https:\/\/supgaja\.com\/weekly\/2026-W52\/"/);
  const [sitemap, llms, insights, vacancy] = b.all;
  assert.match(sitemap, /supgaja\.com\/weekly\/</);
  assert.match(sitemap, /supgaja\.com\/weekly\/2026-W52\/</);
  assert.match(llms, /\]\(https:\/\/supgaja\.com\/weekly\/\)/);
  for (const html of [insights, vacancy]) assert.match(html, /href="\/weekly\/2026-W52\/"/);
});

for (const [name, opts] of [['설정이 false', { enabled: false, snapshots: [snapshot('2026-12-21', base())] }], ['스냅샷이 없음', { enabled: true, snapshots: [] }]]) {
  test(`빌드: ${name}이면 페이지·sitemap·llms 줄·내부 링크가 모두 없다`, (t) => {
    const b = build(t, opts);
    assert.ok(!b.has('weekly'));
    for (const text of b.all) assert.doesNotMatch(text, /\/weekly\//);
  });
}
