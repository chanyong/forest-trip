// 이슈 #65: 통계 조회 화면(/stats/). 표(stats-table.mjs)와 화면 스크립트의 정렬·거르기(public/stats.js)를 검사한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rank } from '../src/lib/rank.mjs';
import { buildStatsTable, buildStatsPage } from './stats-table.mjs';
import { parseQuery, toQuery, sortRows, matches, nextSort, applyPreset, isPreset, DEFAULT_STATE } from '../public/stats.js';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = (t) => {
  const d = fs.mkdtempSync(path.join(tmpdir(), 'stats-table-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
};

const REGIONS = [
  { code: '1', slug: 'gyeonggi', name: '경기·서울·인천' },
  { code: '2', slug: 'gangwon', name: '강원' },
];
const CTX = { site: 'https://supgaja.com', regions: REGIONS, hasPage: (id) => id !== 'F03', alertAttr: (o) => JSON.stringify(o).replace(/"/g, '&quot;'), rating: true };

const kind = (booked, { we = 200, wd = 400, open = 3, price = [70000, 50000] } = {}) => ({ we: [booked, we], wd: [booked, wd], open: [open, 0], price });
const forest = (n, o = {}) => ({
  id: `F0${n}`, name: `시험0${n}휴양림`, type: '국립', sido: '2', sidoName: '강원', sigungu: '춘천시', fresh: 0, naver: [4.5, 200, 3], kinds: { '01': kind(100) }, ...o,
});
const FORESTS = () => [
  forest(1, { kinds: { '01': kind(100), '02': kind(30, { open: 7, price: [30000, 20000] }) } }), // 주말 50%
  forest(2, { type: '공립', sido: '1', sidoName: '서울/인천/경기', sigungu: '가평군', naver: [4.9, 99, 1], kinds: { '01': kind(180, { price: [60000, 40000] }) } }), // 90%, 리뷰 99건
  forest(3, { type: '사립', kinds: { '01': kind(40, { we: 40, price: null }) } }), // 표본 부족, 요금표 없음
  forest(4, { naver: null, kinds: { '02': kind(160) } }), // 숙소 없음, 네이버 없음
  forest(5, { kinds: { '01': kind(100) } }), // F01 과 동률
];
const snapshot = (monday = '2026-12-21', forests = FORESTS(), extra = {}) => ({
  week: '2026-W52', monday, generatedAt: '2026-12-23T22:37:00.000Z', start: '2026-12-24', days: 67, naverAt: '2026-10-26',
  weekends: { this: ['2026-12-25', '2026-12-26'], next: [] }, changes: { total: 0, since: null }, forests, ...extra,
});

// 표의 tr 을 화면 스크립트가 읽는 것과 같은 꼴(속성 → 값)과 보이는 글로 바꾼다
const trs = (html) => [...html.matchAll(/<tr (data-id="[^>]*)>([\s\S]*?)<\/tr>/g)].map(([, attrs, inner]) => {
  const d = Object.fromEntries([...attrs.matchAll(/data-([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
  const cells = Object.fromEntries([...inner.matchAll(/<t[hd][^>]*data-col="(\w+)"[^>]*>([\s\S]*?)<\/t[hd]>/g)].map((m) => [m[1], m[2]]));
  return { d, cells, inner };
});
// 눈에만 보이는 '–'(이슈 #96)는 빼고 본문 글을 견준다
const textOf = (h = '') => h.replace(/<span aria-hidden="true">[–▾]<\/span>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const cell = (rows, id, col, k) => {
  const c = rows.find((r) => r.d.id === id).cells[col];
  if (!k) return textOf(c);
  return textOf(c.match(new RegExp(`<div data-k="${k}">([\\s\\S]*?)</div>`))?.[1]);
};
const ids = (rows) => rows.map((r) => r.d.id);
const colsOf = (html) => [...html.matchAll(/<th scope="col" data-col="(\w+)"/g)].map((m) => m[1]);
const table = (o = {}) => buildStatsTable(o.snap || snapshot(), o.weekly || [], { ...CTX, ...o.ctx });

test('표의 값은 스냅샷 계산과 같고, 표본 부족·없음·정보 없음은 빈칸으로 두지 않는다', () => {
  const snap = snapshot();
  const rows = trs(table({ snap }).body);
  assert.equal(rows.length, 5);
  for (const k of ['01', '02']) {
    for (const [col, metric] of [['weekend', 'weekend'], ['weekday', 'weekday']]) {
      for (const r of rank(snap, { metric, kind: k }).items) {
        assert.equal(cell(rows, r.id, col, k), `${r.value}%`);
        assert.equal(rows.find((x) => x.d.id === r.id).d[`${col}-${k}`], String(r.value));
      }
    }
  }
  assert.equal(cell(rows, 'F03', 'weekend', '01'), '표본 부족 받는 칸 40개');
  assert.equal(rows.find((r) => r.d.id === 'F03').d['weekend-01'], undefined);
  assert.equal(cell(rows, 'F04', 'weekend', '01'), '시설 없음');
  assert.equal(cell(rows, 'F04', 'price', '01'), '시설 없음');
  assert.equal(cell(rows, 'F03', 'price', '01'), '정보 없음');
  assert.equal(cell(rows, 'F01', 'price', '01'), '평균 70,000원 최저 50,000원');
  assert.equal(cell(rows, 'F01', 'price', '02'), '평균 30,000원 최저 20,000원');
  assert.equal(cell(rows, 'F01', 'open', '01'), '3건');
  assert.equal(cell(rows, 'F01', 'open', '02'), '7건');
  assert.equal(cell(rows, 'F02', 'rating'), '리뷰 100건 미만');
  assert.equal(cell(rows, 'F02', 'reviews'), '99');
  assert.equal(cell(rows, 'F01', 'rating'), '4.50');
  assert.equal(cell(rows, 'F04', 'rating'), '정보 없음');
  assert.equal(cell(rows, 'F04', 'reviews'), '정보 없음');
  for (const r of rows) for (const [col, c] of Object.entries(r.cells)) assert.ok(textOf(c), `${r.d.id} ${col} 빈칸`);
});

test('휴양림 칸: 페이지가 있는 곳만 링크, 빈자리 보기는 앱 화면', () => {
  const rows = trs(table().body);
  const of = (id) => rows.find((r) => r.d.id === id).cells.name;
  assert.match(of('F01'), /href="\/forest\/F01"/);
  assert.doesNotMatch(of('F03'), /href="\/forest\/F03"/);
  assert.match(of('F03'), /href="\/\?forest=F03"/);
  assert.equal(cell(rows, 'F02', 'region'), '서울/인천/경기 가평군');
});

test('기본 정렬은 주말 예약률 높은 순, 동률은 이름순, 표본 부족·없음은 뒤. 화면 스크립트의 정렬과 같다', () => {
  const rows = trs(table().body);
  assert.deepEqual(ids(rows), ['F02', 'F01', 'F05', 'F03', 'F04']);
  assert.deepEqual(sortRows(rows.map((r) => r.d), DEFAULT_STATE).map((r) => r.id), ids(rows));
});

test('정렬: 오름·내림 모두 값 없는 행은 뒤, 동률은 이름순', () => {
  const rows = trs(table().body).map((r) => r.d);
  const order = (sort, dir, k = 'lodging') => sortRows(rows, { ...DEFAULT_STATE, sort, dir, kind: k }).map((r) => r.id);
  assert.deepEqual(order('weekend', 'asc'), ['F01', 'F05', 'F02', 'F03', 'F04']);
  assert.deepEqual(order('price', 'asc'), ['F02', 'F01', 'F05', 'F03', 'F04']);
  assert.deepEqual(order('price', 'desc'), ['F01', 'F05', 'F02', 'F03', 'F04']);
  assert.deepEqual(order('weekend', 'desc', 'camp'), ['F04', 'F01', 'F02', 'F03', 'F05']);
  assert.deepEqual(order('name', 'desc'), ['F05', 'F04', 'F03', 'F02', 'F01']);
  assert.deepEqual(order('region', 'asc')[0], 'F02');
  assert.deepEqual(order('type', 'asc'), ['F02', 'F01', 'F04', 'F05', 'F03']); // 공립, 국립, 사립
  assert.deepEqual(order('rating', 'desc'), ['F01', 'F03', 'F05', 'F02', 'F04']);
  assert.deepEqual(order('reviews', 'asc'), ['F02', 'F01', 'F03', 'F05', 'F04']);
});

test('열 머리를 누르면: 새 열은 기본 방향, 같은 열은 뒤집기', () => {
  assert.deepEqual(nextSort(DEFAULT_STATE, 'weekend'), { ...DEFAULT_STATE, dir: 'asc' });
  assert.equal(nextSort(DEFAULT_STATE, 'price').dir, 'asc');
  assert.equal(nextSort(DEFAULT_STATE, 'name').dir, 'asc');
  assert.equal(nextSort(DEFAULT_STATE, 'reviews').dir, 'desc');
});

test('거르기: 지역·운영·이름', () => {
  const rows = trs(table().body).map((r) => r.d);
  const pick = (o) => rows.filter((r) => matches(r, { ...DEFAULT_STATE, ...o })).map((r) => r.id);
  assert.deepEqual(pick({ region: 'gyeonggi' }), ['F02']);
  assert.deepEqual(pick({ type: 'private' }), ['F03']);
  assert.deepEqual(pick({ q: ' 시험 05 ' }), ['F05']);
  assert.deepEqual(pick({ region: 'gyeonggi', type: 'national' }), []);
});

test('고르기 단추: 켜고 끄며, 거른 줄과 주소 왕복', () => {
  const rows = trs(table().body).map((r) => r.d);
  const cheap = applyPreset(DEFAULT_STATE, 'cheap');
  assert.ok(isPreset(cheap, 'cheap'));
  assert.deepEqual([cheap.sort, cheap.dir], ['price', 'asc']);
  assert.deepEqual(applyPreset(cheap, 'cheap'), DEFAULT_STATE);
  const open = applyPreset(DEFAULT_STATE, 'open');
  assert.deepEqual(rows.filter((r) => matches(r, open)).map((r) => r.id), ['F02', 'F01', 'F05', 'F03']);
  const down = { 'change-01': '-5', name: 'a' };
  assert.ok(matches(down, applyPreset(DEFAULT_STATE, 'down')));
  assert.ok(!matches({ 'change-01': '0', name: 'a' }, applyPreset(DEFAULT_STATE, 'down')));
  assert.ok(!matches({ name: 'a' }, applyPreset(DEFAULT_STATE, 'down')));
  assert.equal(toQuery(open), '?only=open');
  assert.equal(parseQuery('?only=open', { sorts: [], regions: [] }).only, 'open');
  assert.equal(parseQuery('?only=x', { sorts: [], regions: [] }).only, '');
  const presets = (o) => [...table(o).body.matchAll(/data-preset="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(presets(), ['open', 'cheap', 'star'], '지난주 자료가 없으면 내린 곳 단추 없음');
  assert.deepEqual(presets({ ctx: { rating: false } }), ['open', 'cheap']);
});

test('고르기 단추 둘: 거르기는 함께, 순서는 하나만, 주소로 다시 열면 같다', () => {
  const press = (...names) => names.reduce(applyPreset, DEFAULT_STATE);
  const on = (s) => ['open', 'cheap', 'down', 'star'].filter((n) => isPreset(s, n));
  const both = press('down', 'open');
  assert.deepEqual(on(both), ['open', 'down']);
  assert.equal(both.only, 'open,down');
  const rows = [{ name: 'a', 'open-01': '1', 'change-01': '-1' }, { name: 'b', 'open-01': '1', 'change-01': '2' }, { name: 'c', 'open-01': '0', 'change-01': '-1' }];
  assert.deepEqual(rows.filter((r) => matches(r, both)).map((r) => r.name), ['a']);
  assert.deepEqual(on(applyPreset(both, 'open')), ['down']);
  assert.deepEqual(on(press('open', 'down', 'cheap')), ['open', 'cheap', 'down']);
  assert.deepEqual(on(press('open', 'down', 'cheap', 'star')), ['open', 'down', 'star']);
  assert.deepEqual(on(press('open', 'star', 'star')), ['open']);
  const full = press('open', 'down', 'cheap');
  assert.deepEqual(parseQuery(toQuery(full), { sorts: ['price'], regions: [] }), full);
  assert.equal(parseQuery('?only=down,x,open', { sorts: [], regions: [] }).only, 'open,down');
});

const ALLOWED = { sorts: ['name', 'region', 'type', 'weekday', 'weekend', 'price', 'open'], regions: ['gyeonggi', 'gangwon'] };

test('주소 쿼리: 기본 상태는 비고, 왕복하며, 모르는 값은 무시한다', () => {
  assert.equal(toQuery(DEFAULT_STATE), '');
  assert.deepEqual(parseQuery('', ALLOWED), DEFAULT_STATE);
  const state = { sort: 'price', dir: 'asc', region: 'gangwon', type: 'national', kind: 'camp', q: '숲 & 물', only: 'down' };
  assert.deepEqual(parseQuery(toQuery(state), ALLOWED), state);
  assert.match(toQuery(state), /^\?sort=price&dir=asc&region=gangwon&type=national&kind=camp&q=/);
  assert.equal(toQuery({ ...DEFAULT_STATE, dir: 'asc' }), '?sort=weekend&dir=asc');
  assert.deepEqual(parseQuery('?sort=rating&dir=up&region=mars&type=x&kind=tent&utm_source=a', ALLOWED), DEFAULT_STATE);
  assert.equal(parseQuery('?sort=price', ALLOWED).dir, 'asc', '방향이 없으면 열의 기본 방향');
});

test('지난주 대비: 연속한 두 주의 스냅샷이 있을 때만, 값은 rank() 의 up/down 과 같다', () => {
  assert.ok(!colsOf(table().body).includes('change'));
  const now = snapshot();
  const before = snapshot('2026-12-14', [
    forest(1, { kinds: { '01': kind(80) } }), // +10
    forest(2, { kinds: { '01': kind(190) } }), // -5
    forest(5), // 0
  ]);
  assert.ok(!colsOf(table({ weekly: [now] }).body).includes('change'));
  assert.ok(!colsOf(table({ weekly: [snapshot('2026-12-07'), now] }).body).includes('change'), '한 주를 건너뛰면 없음');
  const { body } = table({ weekly: [before, now] });
  assert.ok(colsOf(body).includes('change'));
  assert.match(body, /주간 리포트 기준/);
  const rows = trs(body);
  for (const metric of ['up', 'down']) {
    for (const r of rank(now, { metric, kind: '01', prev: before }).items) {
      assert.equal(rows.find((x) => x.d.id === r.id).d['change-01'], String(r.value));
      assert.equal(cell(rows, r.id, 'change', '01'), `${r.value > 0 ? '+' : ''}${r.value}%p ${r.from}% → ${r.to}%`);
    }
  }
  assert.equal(cell(rows, 'F05', 'change', '01'), '0%p 50% → 50%');
  assert.equal(cell(rows, 'F03', 'change', '01'), '표본 부족');
  assert.equal(cell(rows, 'F04', 'change', '01'), '시설 없음');
});

const RATING_WORDS = /별점|네이버|리뷰|rating|reviews/;

test('별점·리뷰 수: 출처·기준일·조건을 적고, 끄거나 기준일이 없으면 열·안내·정렬 선택지가 모두 없다', () => {
  const on = table();
  assert.deepEqual(colsOf(on.body), ['name', 'region', 'type', 'weekday', 'weekend', 'price', 'open', 'rating', 'reviews']);
  const text = textOf(on.body);
  assert.match(text, /네이버 지도 방문자 리뷰 기준/);
  assert.match(text, /2026-10-26 기준/);
  assert.match(text, /방문자 리뷰 100건 이상/);
  assert.doesNotMatch(on.body, /naver\.com|naver\.me/);
  const { naverAt, ...noDate } = snapshot();
  assert.ok(naverAt);
  for (const r of [table({ ctx: { rating: false } }), table({ snap: noDate })]) {
    assert.deepEqual(colsOf(r.body), ['name', 'region', 'type', 'weekday', 'weekend', 'price', 'open']);
    assert.doesNotMatch(r.body + r.title + r.description + JSON.stringify(r.jsonld), RATING_WORDS);
  }
});

test('머리말·안내문·알림·구조 정보', () => {
  const r = table();
  const text = textOf(r.body);
  assert.equal(r.urlPath, '/stats/');
  assert.match(text, /2026년 12월 24일 07:37\(KST\)/);
  assert.match(text, /2026-12-24 ~ 2027-02-28/);
  assert.match(text, /조건 없이 전체를 비교/);
  assert.match(text, /하루 두 번 다시 만듭니다/);
  assert.match(text, /산식과 한계/);
  assert.match(r.body, /data-alert=/);
  assert.match(r.body, /<script type="module" src="\/stats\.js"><\/script>/);
  assert.match(r.body, /aria-live="polite"/);
  assert.match(text, /조건에 맞는 휴양림이 없습니다\. 조건을 지워 보세요\./);
  assert.deepEqual(r.jsonld.map((x) => x['@type']), ['BreadcrumbList', 'ItemList']);
  assert.deepEqual(r.jsonld[1].itemListElement.map((x) => x.name), ['시험02휴양림', '시험01휴양림', '시험05휴양림', '시험03휴양림', '시험04휴양림']);
});

test('금지 낱말이 없다', () => {
  const r = table({ weekly: [snapshot('2026-12-14'), snapshot()] });
  const all = [r.title, r.description, textOf(r.body), JSON.stringify(r.jsonld)].join(' ').replaceAll('비공식', '');
  assert.doesNotMatch(all, /인기|최고|공식|광고|제휴/);
});

test('끄면 페이지·링크·llms 줄이 모두 빈다', () => {
  assert.deepEqual(buildStatsPage({ enabled: false, snapshot: snapshot(), weekly: [], ctx: CTX }), { pages: [], linkHtml: '', guides: [] });
  const on = buildStatsPage({ enabled: true, snapshot: snapshot(), weekly: [], ctx: CTX });
  assert.deepEqual(on.pages.map((p) => p.urlPath), ['/stats/']);
  assert.match(on.linkHtml, /href="\/stats\/"/);
  assert.equal(on.guides[0].path, '/stats/');
});

// 실제 build-static.mjs 를 임시 폴더로 돌린다
function build(t, conf) {
  const d = tmp(t);
  const dist = path.join(d, 'dist'), weekly = path.join(d, 'weekly'), file = path.join(d, 'stats.json');
  fs.mkdirSync(dist);
  fs.writeFileSync(path.join(dist, 'index.html'), '<!--HOME_STATIC-->');
  fs.writeFileSync(path.join(dist, 'faq.html'), '<!--FAQ_JSONLD-->');
  fs.writeFileSync(path.join(dist, 'about.html'), '{{FOREST_COUNT}}');
  fs.writeFileSync(file, JSON.stringify(conf));
  execFileSync(process.execPath, [path.join(WEB, 'scripts/build-static.mjs')], {
    env: { ...process.env, SUPGAJA_DIST: dist, SUPGAJA_WEEKLY_DIR: weekly, SUPGAJA_STATS_FILE: file }, stdio: 'pipe',
  });
  const read = (f) => fs.readFileSync(path.join(dist, f), 'utf8');
  return {
    has: (f) => fs.existsSync(path.join(dist, f)), read,
    all: ['sitemap.xml', 'llms.txt', 'insights/index.html', 'forest/index.html'].map(read),
  };
}

test('빌드: 켜져 있으면 전체 휴양림 표와 sitemap·llms·내부 링크가 생긴다', (t) => {
  const b = build(t, { enabled: true, naverRating: true });
  const html = b.read('stats/index.html');
  const status = JSON.parse(fs.readFileSync(path.join(WEB, 'public/data/status.json'), 'utf8'));
  assert.equal(trs(html).length, status.forests.length);
  assert.match(html, /<link rel="canonical" href="https:\/\/supgaja\.com\/stats\/"/);
  assert.ok(colsOf(html).includes('rating'));
  const [sitemap, llms, insights, forests] = b.all;
  assert.match(sitemap, /supgaja\.com\/stats\/</);
  assert.match(llms, /\]\(https:\/\/supgaja\.com\/stats\/\)/);
  // 공통 머리글의 메뉴(이슈 #93)는 빼고 본문의 링크만 본다
  for (const page of [insights, forests]) assert.equal(page.replace(/<header class="top">[\s\S]*?<\/header>/, '').match(/href="\/stats\/"/g)?.length, 1);
});

test('빌드: 세 통계 화면에 같은 메뉴가 있고 지금 화면이 표시된다', (t) => {
  const b = build(t, { enabled: true, naverRating: true });
  for (const [file, path_] of [['stats/index.html', '/stats/'], ['rank/index.html', '/rank/'], ['rank/weekend/index.html', '/rank/']]) {
    const menu = b.read(file).match(/<nav class="stabs"[\s\S]*?<\/nav>/)[0];
    assert.match(menu, new RegExp(`href="${path_}" aria-current="page"`), file);
    assert.match(menu, /href="\/rank\/"/);
    assert.match(menu, /href="\/stats\/"/);
    assert.doesNotMatch(menu, /\/weekly\//, '스냅샷이 없으면 주간 리포트 메뉴도 없다');
  }
});

test('빌드: enabled 가 false 면 페이지·sitemap·llms 줄·내부 링크가 모두 없다', (t) => {
  const b = build(t, { enabled: false, naverRating: true });
  assert.ok(!b.has('stats'));
  for (const text of b.all) assert.doesNotMatch(text, /\/stats\//);
});

test('빌드: naverRating 이 false 면 별점·리뷰 열이 없다', (t) => {
  const html = build(t, { enabled: true, naverRating: false }).read('stats/index.html');
  assert.deepEqual(colsOf(html), ['name', 'region', 'type', 'weekday', 'weekend', 'price', 'open']);
  assert.doesNotMatch(html.split('<main>')[1].split('</main>')[0], RATING_WORDS);
});
