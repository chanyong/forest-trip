// 이슈 #51(컨설팅 9번·대표 결정 6): 휴양림 상세의 객실 구성·정원별 요금표·예약 규칙·순위 한 줄,
// 지역 빈자리 페이지의 구조 정보, 수집값 페이지의 '하루 두 번' 안내, 통계 페이지끼리의 링크.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rank } from '../src/lib/rank.mjs';
import { trimPast } from '../src/lib/past.mjs';
import { buildWeekly } from '../../collector/weekly.mjs';
import { capacityPrices, roomsSection, rulesSection } from './forest-rooms.mjs';
import { won } from './forest-detail.mjs';
import { buildForestRank } from './forest-rank.mjs';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const status = JSON.parse(fs.readFileSync(path.join(WEB, 'public/data/status.json'), 'utf8'));
const strip = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const FORBIDDEN = /인기|최고|(?<!비)공식|광고|제휴|naver\.(com|me)/;

// ---- 정원별 요금표 ----
const good = (kind, cap, pr, extra = {}) => ({ kind, cap, pr, cls: kind === '01' ? '숲속의집' : '야영데크', name: `n${cap}`, maxNights: 2, ...extra });

// 구현과 따로, goods 에서 바로 센다
const BUCKETS = [['3인 이하', 1, 3], ['4~6인', 4, 6], ['7~9인', 7, 9], ['10인 이상', 10, Infinity], ['정원 정보 없음', -Infinity, 0]];
const direct = (goods) => BUCKETS.flatMap(([label, lo, hi]) => {
  const gs = goods.filter((g) => (g.cap || 0) >= lo && (g.cap || 0) <= hi);
  if (!gs.length) return [];
  return [{ label, n: gs.length, prices: [0, 1, 2, 3].map((i) => { const xs = gs.map((g) => g.pr?.[i]).filter((p) => p > 0); return xs.length ? [Math.min(...xs), Math.max(...xs)] : null; }) }];
});

test('요금 글: 천 원 단위로 떨어지지 않으면 원 단위로 적는다(16,500원을 1.6만원으로 줄이지 않는다)', () => {
  assert.equal(won(16500), '16,500원');
  assert.equal(won(75000), '7.5만원');
  assert.equal(won(134000), '13.4만원');
  assert.equal(won(40000), '4만원');
  assert.equal(won(105500), '105,500원');
  assert.equal(won(9000), '9,000원');
});

test('요금표 묶기: 요금 없는 객실·0원·정원 0', () => {
  const goods = [good('01', 2, [10000, 20000, 30000, 40000]), good('01', 3, undefined), good('01', 4, [0, 50000, 0, 70000]), good('01', 6, [45000, 60000, 80000, 90000]), good('01', 0, undefined)];
  assert.deepEqual(capacityPrices(goods), [
    { label: '3인 이하', n: 2, prices: [[10000, 10000], [20000, 20000], [30000, 30000], [40000, 40000]] },
    { label: '4~6인', n: 2, prices: [[45000, 45000], [50000, 60000], [80000, 80000], [70000, 90000]] },
    { label: '정원 정보 없음', n: 1, prices: [null, null, null, null] },
  ]);
});

test('요금표 값은 모든 휴양림에서 goods 를 직접 센 값과 같다', () => {
  for (const f of status.forests) for (const k of ['01', '02']) {
    const goods = f.goods.filter((g) => g.kind === k);
    assert.deepEqual(capacityPrices(goods), direct(goods), `${f.name} ${k}`);
  }
});

test('객실 구성·요금표: 숙소와 야영장을 나누고, 표는 감싼 영역 안에 있다', () => {
  const f = { goods: [good('01', 4, [42000, 60000, 60000, 60000], { area: '39㎡' }), good('01', 6, [49000, 70000, 70000, 70000]), good('02', 4, undefined)] };
  const html = roomsSection(f, '2026-12-24T02:57:57Z');
  const text = strip(html);
  assert.match(text, /객실 구성·요금표/);
  // 출처·수집일·실제 결제 금액 고지(#51 검토 의견): 표가 휴양림 페이지 전체에 나가므로 구역 안에 둔다
  assert.match(text, /출처: 숲나들e에 공개된 객실 목록·요금표\. 수집일 2026-12-24\./);
  assert.match(text, /실제 결제 금액은 숲나들e에서 확인하세요/);
  assert.match(text, /숲나들e와 무관한 비공식 안내/);
  assert.match(text, /요금표 기준/);
  assert.match(text, /성수기 기간은 수집 자료에 없/);
  // 수량은 수집한 객실만 센다(#22 표본 검수: 20곳 중 4곳에서 등록 시설보다 적었다)
  assert.match(text, /수량은 숲가자가 수집한 객실·사이트 기준이라 수련장·강의실 등 일부 시설이 빠졌을 수 있습니다/);
  assert.ok(html.indexOf('<h3>숙소</h3>') < html.indexOf('<h3>야영장</h3>'));
  assert.match(text, /4~6인 2실 42,000~49,000 60,000~70,000 60,000~70,000 60,000~70,000/);
  assert.match(text, /4~6인 1곳 - - - -/);
  assert.equal([...html.matchAll(/<table/g)].length, [...html.matchAll(/<div style="overflow-x:auto[^"]*"><table/g)].length);
  assert.doesNotMatch(text, FORBIDDEN);
  assert.equal(roomsSection({ goods: [] }), '');
});

test('예약 규칙: 자료에 있는 것만 적는다', () => {
  const goods = [good('01', 4, null, { maxNights: 2 }), good('01', 6, null, { maxNights: 3 }), good('02', 4, null, { maxNights: 2 })];
  const full = strip(rulesSection({ checkin: '15:00', checkout: '11:00', goods }, { html: '지금은 2/28까지' }));
  assert.match(full, /예약 규칙 입실 15:00 · 퇴실 11:00/);
  assert.match(full, /최대 숙박: 숙소 2~3박\(객실에 따라 다름\), 야영장 2박/);
  assert.match(full, /예약은 언제 열리나요\? 지금은 2\/28까지/);
  const bare = strip(rulesSection({ checkout: '11:00', goods: [] }, null));
  assert.equal(bare, '예약 규칙 퇴실 11:00');
  assert.equal(rulesSection({ goods: [] }, null), '');
});

// ---- 순위 한 줄 ----
const REGIONS = [{ code: '2', slug: 'gangwon', name: '강원' }, { code: '9', slug: 'jeju', name: '제주' }];
const forest = (id, sido, booked, we = 200, kind = '01') => ({ id, name: id, type: '국립', sido, sidoName: sido, sigungu: 'x', fresh: 0, kinds: { [kind]: { we: [booked, we], wd: [1, 400], open: [1, 0], price: null } } });
const snap = { monday: '2026-12-21', forests: [
  forest('g1', '2', 190), forest('g2', '2', 180), forest('g3', '2', 180), forest('g4', '2', 100), forest('g5', '2', 90),
  forest('gShort', '2', 40, 50), forest('j1', '9', 185), forest('j2', '9', 10), forest('camp', '2', 150, 200, '02'),
] };
const PATHS = ['/rank/weekend/', '/rank/weekend/gangwon/'];
const lineOf = (o = {}) => buildForestRank({ enabled: true, snapshot: snap, regions: REGIONS, paths: PATHS, ...o });

test('순위 한 줄은 rank() 와 같다(동률 포함)', () => {
  const line = lineOf();
  const nation = rank(snap, { metric: 'weekend', kind: '01' }).items;
  const region = rank(snap, { metric: 'weekend', kind: '01', sido: '2' }).items;
  for (const r of region) {
    const n = nation.find((x) => x.id === r.id);
    assert.ok(strip(line(r.id)).startsWith(`숙소 주말 예약률 ${n.value}% — 전국 ${nation.length}곳 중 ${n.rank}위, 강원 ${region.length}곳 중 ${r.rank}위`), r.id);
  }
  assert.equal(nation.find((x) => x.id === 'g2').rank, nation.find((x) => x.id === 'g3').rank);
  assert.match(line('g1'), /href="\/rank\/weekend\/"/);
  assert.match(line('g1'), /href="\/rank\/weekend\/gangwon\/"/);
});

test('순위 한 줄: 표본 부족, 지역 순위 페이지가 없는 곳, 야영장만, 꺼짐', () => {
  const line = lineOf();
  assert.match(strip(line('gShort')), /표본 부족/);
  assert.doesNotMatch(strip(line('gShort')), /\d+위|\d+%/);
  const j = strip(line('j1'));
  assert.match(j, /전국 7곳 중 2위/);
  assert.doesNotMatch(j, /제주/);
  assert.doesNotMatch(line('j1'), /\/rank\/weekend\/jeju\//);
  assert.match(strip(line('camp')), /^야영장 주말 예약률 75% — 전국 1곳 중 1위/);
  assert.doesNotMatch(line('camp'), /href=/, '야영장 표가 없는 순위 페이지로는 보내지 않는다');
  assert.equal(line('없는곳'), '');
  assert.equal(lineOf({ enabled: false })('g1'), '');
  assert.doesNotMatch(strip(['g1', 'gShort', 'j1', 'camp'].map(line).join(' ')), FORBIDDEN);
});

// ---- 실제 build-static.mjs 를 지금 저장소의 수집 자료로 임시 폴더에 돌린다 ----
const dirs = [];
function realBuild(enabled) {
  const d = fs.mkdtempSync(path.join(tmpdir(), 'forest-detail-'));
  dirs.push(d);
  const dist = path.join(d, 'dist'), weekly = path.join(d, 'weekly'), conf = path.join(d, 'stats.json');
  fs.mkdirSync(dist);
  fs.mkdirSync(weekly);
  fs.writeFileSync(path.join(dist, 'index.html'), '<!--HOME_STATIC-->');
  fs.writeFileSync(path.join(dist, 'faq.html'), '<!--FAQ_JSONLD-->');
  fs.writeFileSync(path.join(dist, 'about.html'), '{{FOREST_COUNT}}');
  fs.writeFileSync(conf, JSON.stringify({ enabled, naverRating: true }));
  execFileSync(process.execPath, [path.join(WEB, 'scripts/build-static.mjs')], {
    env: { ...process.env, SUPGAJA_DIST: dist, SUPGAJA_WEEKLY_DIR: weekly, SUPGAJA_STATS_FILE: conf }, stdio: 'pipe',
  });
  const read = (u) => fs.readFileSync(path.join(dist, u.slice(1), 'index.html'), 'utf8');
  const urls = [...fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8').matchAll(/<loc>https:\/\/supgaja\.com([^<]*)<\/loc>/g)].map((m) => m[1]);
  return { read, urls };
}
let on, off;
before(() => { on = realBuild(true); off = realBuild(false); });
after(() => dirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const ld = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const typed = (html, type) => ld(html).find((x) => x['@type'] === type);
const rankLine = (html) => (html.match(/<p class="note" data-sec="rank">[\s\S]*?<\/p>/) || [''])[0];

test('빌드: 휴양림 페이지의 객실 구성·예약 규칙·순위 한 줄', () => {
  const liveSnap = buildWeekly(trimPast(status), []);
  const nation = rank(liveSnap, { metric: 'weekend', kind: '01' }).items;
  let ranked = 0;
  for (const u of on.urls.filter((x) => /^\/forest\/.+/.test(x))) {
    const id = decodeURIComponent(u.split('/')[2]);
    const html = on.read(u);
    assert.equal(html.split('객실 구성·요금표').length - 1, 1, u);
    assert.ok(!html.includes('<h2>예약은 언제 열리나요?</h2>'), u);
    const r = nation.find((x) => x.id === id);
    if (r) { ranked++; assert.ok(strip(rankLine(html)).startsWith(`숙소 주말 예약률 ${r.value}% — 전국 ${nation.length}곳 중 ${r.rank}위`), u); }
    else if (liveSnap.forests.find((f) => f.id === id).kinds['01']) assert.match(rankLine(html), /표본 부족/, u);
  }
  assert.ok(ranked > 100, `${ranked}`);
});

test('빌드: enabled 가 false 면 휴양림 페이지에서 순위 줄과 통계 링크가 빠진다', () => {
  for (const u of off.urls.filter((x) => /^\/forest\//.test(x))) assert.doesNotMatch(off.read(u), /data-sec="rank"|href="\/(rank|stats)\//, u);
  assert.match(off.read('/forest/0101'), /객실 구성·요금표/);
});

test('빌드: 지역 빈자리 페이지의 소제목·BreadcrumbList·ItemList', () => {
  const pages = on.urls.filter((x) => x.startsWith('/vacancy/'));
  assert.equal(pages.length, 29);
  for (const u of pages) {
    const html = on.read(u);
    assert.match(html, /<h2>다른 시기·지역 보기<\/h2>/, u);
    assert.match(html, /<h2>빈자리가 있는 휴양림<\/h2>/, u);
    const rows = [...html.matchAll(/<tr><td><a href="([^"]+)"><b>([\s\S]*?)<\/b>/g)];
    const list = typed(html, 'ItemList');
    if (!rows.length) { assert.equal(list, undefined, u); } else {
      assert.equal(list.itemListElement.length, rows.length, u);
      list.itemListElement.forEach((x, i) => {
        assert.equal(x.position, i + 1);
        assert.equal(x.url, rows[i][1].startsWith('/forest/') ? `https://supgaja.com${rows[i][1]}` : undefined, u);
      });
    }
    const crumb = typed(html, 'BreadcrumbList').itemListElement;
    const shown = strip(html.match(/<p class="crumb">[\s\S]*?<\/p>/)[0]).split('›');
    assert.equal(crumb.length, shown.length, u);
    assert.equal(crumb.at(-1).item, `https://supgaja.com${u}`, u);
    for (const x of crumb) assert.ok(x.item === 'https://supgaja.com/' || on.urls.includes(x.item.replace('https://supgaja.com', '')), x.item);
  }
});

test('빌드: 수집값 페이지마다 "하루 두 번" 안내가 한 번씩만', () => {
  for (const b of [on, off]) {
    const collected = b.urls.filter((u) => /^\/(forest|vacancy|season|hub|reservation|insights|rank|stats)\b/.test(u));
    assert.ok(collected.length > 200);
    for (const u of collected) {
      assert.equal(b.read(u).split('하루 두 번 다시 만듭니다').length - 1, 1, u);
      assert.match(strip(b.read(u)), /지금 빈자리는 빈자리 찾기 에서 확인하세요/, u);
    }
    for (const u of ['/network']) assert.doesNotMatch(b.read(u), /하루 두 번/);
  }
});

test('빌드: /rank/ 전국 쪽과 /stats/ 가 서로를 가리킨다', () => {
  const nations = on.urls.filter((u) => /^\/rank\/([a-z]+\/)?$/.test(u));
  assert.ok(nations.length >= 4);
  for (const u of nations) assert.match(on.read(u), /<a href="\/stats\/">전체 비교표/, u);
  for (const u of on.urls.filter((x) => /^\/rank\/[a-z]+\/[a-z]+\/$/.test(x))) assert.doesNotMatch(on.read(u).replace(/<header class="top">[\s\S]*?<\/header>/, '').replace(/<nav class="stabs"[\s\S]*?<\/nav>/, ''), /href="\/stats\/"/, u); // 지역 쪽은 메뉴로만 간다(#83)
  assert.match(on.read('/stats/'), /href="\/rank\/"/);
});
