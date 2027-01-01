// 이슈 #64: 상시 순위 페이지(/rank/). 작은 스냅샷 꼴 자료와, 실제 수집 자료로 돌리는 빌드로 검사한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rank } from '../src/lib/rank.mjs';
import { pairwise } from './similarity.mjs';
import { buildRankPages, latestNaverAt } from './rank-pages.mjs';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = (t) => {
  const d = fs.mkdtempSync(path.join(tmpdir(), 'rank-pages-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
};

const REGIONS = [
  { code: '1', slug: 'gyeonggi', name: '경기·서울·인천' },
  { code: '2', slug: 'gangwon', name: '강원' },
  { code: '9', slug: 'jeju', name: '제주' },
];
const CTX = { site: 'https://supgaja.com', regions: REGIONS, hasPage: (id) => id !== 'F03', alertAttr: (o) => JSON.stringify(o).replace(/"/g, '&quot;') };

const forest = (n, { sido, kind = '01', booked = 190 - n * 3, we = 200, price = [50000 + n * 1000, 40000 + n * 1000], naver = [4 + (n % 9) / 10, 100 + n, 3] }) => ({
  id: `F${String(n).padStart(2, '0')}`, name: `시험${String(n).padStart(2, '0')}휴양림`, type: '국립', sido, sidoName: sido === '1' ? '서울/인천/경기' : sido === '2' ? '강원' : '제주', sigungu: `${n}번군`, fresh: 0, naver,
  kinds: { [kind]: { we: [booked, we], wd: [Math.floor(booked / 3), 400], open: [1, 0], price } },
});
// 경기 8곳, 강원 7곳, 제주 4곳
const base = () => Array.from({ length: 19 }, (_, i) => forest(i + 1, { sido: i < 8 ? '1' : i < 15 ? '2' : '9' }));
const snapshot = (forests = base(), extra = {}) => ({
  week: '2026-W52', monday: '2026-12-21', generatedAt: '2026-12-23T22:37:07.906Z', start: '2026-12-24', days: 67, naverAt: '2026-10-26',
  weekends: { this: [], next: [] }, changes: { total: 0, since: null }, forests, ...extra,
});
const build = (o = {}) => buildRankPages({ enabled: true, rating: true, snapshot: snapshot(), ctx: CTX, ...o });
const byPath = (r) => new Map(r.pages.map((p) => [p.urlPath, p]));
const rows = (html) => [...html.matchAll(/<tr data-id="([^"]+)"><td>(\d+)<\/td>[\s\S]*?<td class="val">([\s\S]*?)<\/td>/g)].map((m) => ({ id: m[1], rank: +m[2], value: m[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }));
const section = (html, key) => (html.match(new RegExp(`<section data-sec="${key}">[\\s\\S]*?</section>`)) || [''])[0];
const won = (n) => `${n.toLocaleString('en-US')}원`;
const FMT = { weekend: (r) => `${r.value}%`, weekday: (r) => `${r.value}%`, price: (r) => `평균 ${won(r.value)} 최저 ${won(r.min)}`, rating: (r) => r.value.toFixed(2) };
const OPTS = { weekend: { metric: 'weekend', kind: '01' }, weekday: { metric: 'weekday', kind: '01' }, price: { metric: 'price', kind: '01', minSample: 1 }, rating: { metric: 'rating' } };
const expected = (snap, topic, sido) => rank(snap, { ...OPTS[topic], sido }).items.filter((r) => sido || r.rank <= 30).map((r) => ({ id: r.id, rank: r.rank, value: FMT[topic](r) }));
const strip = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
// 공통 안내문과 다른 페이지로 가는 링크 묶음·버튼을 뺀 본문
const ownText = (html) => strip(html.replace(/<section class="stats-notice">[\s\S]*?<\/section>|<nav [\s\S]*?<\/nav>|<div class="actions">[\s\S]*?<\/div>/g, ' '));
const everything = (r) => r.pages.map((p) => p.body + p.title + p.description + JSON.stringify(p.jsonld)).join('\n')
  + r.insightsHtml + REGIONS.map((g) => r.vacancyHtml(g.slug)).join('') + JSON.stringify(r.guides);

const ALL_PATHS = ['/rank/', '/rank/weekend/', '/rank/weekend/gyeonggi/', '/rank/weekend/gangwon/', '/rank/weekday/', '/rank/weekday/gyeonggi/', '/rank/weekday/gangwon/', '/rank/price/', '/rank/price/gyeonggi/', '/rank/price/gangwon/', '/rank/rating/'];

test('주소: 목록·전국·지역·별점. 5곳이 안 되는 지역은 페이지도 링크도 없다', () => {
  const r = build();
  assert.deepEqual(r.pages.map((p) => p.urlPath).sort(), [...ALL_PATHS].sort());
  assert.doesNotMatch(everything(r), /\/rank\/[a-z]+\/jeju\//);
  assert.equal(r.vacancyHtml('jeju'), '');
  assert.equal(r.vacancyHtml('all'), '');
  for (const t of ['weekend', 'weekday', 'price']) assert.ok(r.vacancyHtml('gangwon').includes(`href="/rank/${t}/gangwon/"`), t);
  assert.match(r.insightsHtml, /href="\/rank\/weekend\/"/);
  // 모든 /rank/ 링크는 만든 페이지를 가리킨다
  const made = new Set(r.pages.map((p) => p.urlPath));
  for (const [, href] of everything(r).matchAll(/href="(\/rank\/[^"]*)"/g)) assert.ok(made.has(href), href);
});

test('5곳 기준은 주제마다 따로 본다', () => {
  // 제주에 5번째 곳을 더하되 요금표가 없으면 예약률 페이지만 생긴다
  const r = build({ snapshot: snapshot([...base(), forest(20, { sido: '9', price: null })]) });
  const p = byPath(r);
  assert.ok(p.has('/rank/weekend/jeju/') && p.has('/rank/weekday/jeju/'));
  assert.ok(!p.has('/rank/price/jeju/'));
});

test('표의 순위와 값은 rank() 와 같고, 지역 페이지는 기준을 채운 곳 전체를 싣는다', () => {
  const snap = snapshot();
  const p = byPath(build({ snapshot: snap }));
  for (const topic of ['weekend', 'weekday', 'price']) {
    assert.deepEqual(rows(section(p.get(`/rank/${topic}/`).body, 'lodging')), expected(snap, topic), topic);
    assert.deepEqual(rows(section(p.get(`/rank/${topic}/gangwon/`).body, 'lodging')), expected(snap, topic, '2'), topic);
  }
  assert.deepEqual(rows(section(p.get('/rank/rating/').body, 'lodging')), expected(snap, 'rating'));
  assert.equal(rows(p.get('/rank/weekend/gangwon/').body).length, 7);
});

test('전국 표는 30위까지, 야영장 표는 기준을 채운 곳이 10곳 이상일 때만', () => {
  const many = Array.from({ length: 40 }, (_, i) => forest(i + 1, { sido: '1', booked: 199 - i }));
  const camps = (n) => Array.from({ length: n }, (_, i) => forest(60 + i, { sido: '2', kind: '02', booked: 150 - i }));
  const page = (n) => byPath(build({ snapshot: snapshot([...many, ...camps(n)]) })).get('/rank/weekend/').body;
  assert.equal(rows(section(page(9), 'lodging')).length, 30);
  assert.match(strip(page(9)), /40곳 가운데 30위까지/);
  assert.equal(section(page(9), 'camp'), '');
  assert.equal(rows(section(page(10), 'camp')).length, 10);
  assert.equal(section(byPath(build({ snapshot: snapshot([...many, ...camps(10)]) })).get('/rank/weekend/gyeonggi/').body, 'camp'), '');
});

test('제목·기준 시각·조회 기간·요약·알림·이동 링크', () => {
  const weeklyHtml = '<p class="note">최신 주간 리포트: <a href="/weekly/2026-W52/">x</a></p>';
  const p = byPath(build({ weeklyHtml }));
  const g = p.get('/rank/weekend/gangwon/');
  assert.equal(g.title, '강원 자연휴양림 주말 예약률 순위 · 숲가자');
  assert.match(strip(g.body), /기준 시각 2026년 12월 24일 07:37\(KST\) · 조회 기간 2026-12-24 ~ 2027-02-28 체크인\(1박\)/);
  assert.match(strip(section(g.body, 'summary')), /숙소 7곳/);
  assert.match(strip(g.body), /하루 두 번 다시 만듭니다\. 지금 빈자리는 빈자리 찾기 에서/);
  assert.match(g.body, /href="\/vacancy\/gangwon\/"/);
  assert.match(g.body, /href="\/weekly\/2026-W52\/"/);
  assert.match(g.body, /href="\/rank\/weekend\/gyeonggi\/"/);
  assert.match(g.body, /href="\/rank\/price\/gangwon\/"/);
  assert.match(g.body, /class="stats-notice"/);
  assert.match(g.body, /data-alert="[^"]*&quot;region&quot;[^"]*&quot;강원&quot;/);
  assert.doesNotMatch(p.get('/rank/weekend/').body, /&quot;region&quot;/);
  assert.match(strip(p.get('/rank/price/').body), /비수기 주말 1박 요금표 기준/);
  assert.equal(new Set([...p.values()].map((x) => x.title)).size, p.size, '제목이 모두 다르다');
  assert.equal(new Set([...p.values()].map((x) => x.description)).size, p.size, '설명이 모두 다르다');
});

test('알림 조건은 이미 쓰는 것만: 지역과 주말(true)', () => {
  const pages = build().pages.filter((p) => p.urlPath !== '/rank/');
  for (const p of pages) {
    const attr = p.body.match(/data-alert="([^"]*)"/)[1].replace(/&quot;/g, '"');
    const { label, filters } = JSON.parse(attr);
    assert.deepEqual(filters.at(-1), { key: 'weekend', op: 'eq', value: true }, p.urlPath);
    assert.ok(filters.every((f) => ['region', 'weekend'].includes(f.key)), p.urlPath);
    assert.match(label, /주말 빈자리$/, p.urlPath);
  }
});

test('요약 문장과 본문이 주제·지역마다 다르다', () => {
  const pages = build().pages.filter((p) => p.urlPath !== '/rank/');
  const summaries = pages.map((p) => strip(section(p.body, 'summary')));
  assert.equal(new Set(summaries).size, pages.length);
  const { max, pair } = pairwise(pages.map((p) => ({ id: p.urlPath, text: ownText(p.body) })));
  assert.ok(max < 0.7, `유사도 ${max.toFixed(2)} ${pair}`);
});

test('별점 페이지: 출처·기준일·조건·대상 곳 수, 네이버 링크 없음', () => {
  const body = byPath(build()).get('/rank/rating/').body;
  const text = strip(body);
  assert.match(text, /네이버 지도 방문자 리뷰 기준/);
  assert.match(text, /2026-10-26 기준/);
  assert.match(text, /방문자 리뷰 100건 이상인 19곳 안에서/);
  assert.match(text, /방문자 리뷰 수/);
  assert.doesNotMatch(body, /naver\.(com|me)/);
  assert.match(section(body, 'lodging'), /<h2>전국 휴양림<\/h2>/, '별점은 야영장을 나누지 않은 휴양림 전체 값이라 숙소라고 적지 않는다');
});

test('naverRating 이 false 거나 naverAt 이 없으면 별점 페이지와 그 링크만 없다', () => {
  const { naverAt, ...noDate } = snapshot();
  assert.ok(naverAt);
  for (const r of [build({ rating: false }), build({ snapshot: noDate })]) {
    assert.deepEqual(r.pages.map((p) => p.urlPath).sort(), ALL_PATHS.filter((u) => u !== '/rank/rating/').sort());
    assert.doesNotMatch(everything(r), /rating|별점|네이버/);
  }
});

test('enabled 가 false 면 아무것도 없다', () => {
  const r = build({ enabled: false });
  assert.deepEqual([r.pages, r.guides, r.insightsHtml, r.vacancyHtml('gangwon')], [[], [], '', '']);
});

test('금지 낱말·내부 용어가 없다', () => {
  assert.doesNotMatch(strip(everything(build())), /인기|최고|(?<!비)공식|광고|제휴|metric|sample|표본/);
});

test('구조 정보: BreadcrumbList 와 표의 앞 10곳 ItemList', () => {
  const p = byPath(build());
  const g = p.get('/rank/weekend/gyeonggi/');
  assert.deepEqual(g.jsonld.map((x) => x['@type']), ['BreadcrumbList', 'ItemList']);
  assert.deepEqual(g.jsonld[0].itemListElement.map((x) => x.item), ['https://supgaja.com/', 'https://supgaja.com/rank/', 'https://supgaja.com/rank/weekend/', 'https://supgaja.com/rank/weekend/gyeonggi/']);
  assert.equal(g.jsonld[1].itemListElement.length, 8);
  assert.equal(p.get('/rank/weekend/').jsonld[1].itemListElement.length, 10);
  assert.equal(g.jsonld[1].itemListElement[0].url, 'https://supgaja.com/forest/F01');
  assert.equal(g.jsonld[1].itemListElement[2].url, undefined, '휴양림 페이지가 없는 곳은 주소를 넣지 않는다');
});

test('네이버 기준일은 data/naver.json 에서 가장 늦은 날짜, 파일이 없으면 null', (t) => {
  const f = path.join(tmp(t), 'naver.json');
  assert.equal(latestNaverAt(f), null);
  fs.writeFileSync(f, JSON.stringify({ a: { at: '2026-10-26' }, b: { at: '2026-11-02' }, c: {} }));
  assert.equal(latestNaverAt(f), '2026-11-02');
});

// 실제 build-static.mjs 를 지금 저장소의 수집 자료로 임시 폴더에 돌린다
function realBuild(t, config) {
  const d = tmp(t);
  const dist = path.join(d, 'dist'), weekly = path.join(d, 'weekly'), conf = path.join(d, 'stats.json');
  fs.mkdirSync(dist);
  fs.mkdirSync(weekly);
  fs.writeFileSync(path.join(dist, 'index.html'), '<!--HOME_STATIC-->');
  fs.writeFileSync(path.join(dist, 'faq.html'), '<!--FAQ_JSONLD-->');
  fs.writeFileSync(path.join(dist, 'about.html'), '{{FOREST_COUNT}}');
  fs.writeFileSync(conf, JSON.stringify(config));
  execFileSync(process.execPath, [path.join(WEB, 'scripts/build-static.mjs')], {
    env: { ...process.env, SUPGAJA_DIST: dist, SUPGAJA_WEEKLY_DIR: weekly, SUPGAJA_STATS_FILE: conf }, stdio: 'pipe',
  });
  const read = (f) => fs.readFileSync(path.join(dist, f), 'utf8');
  const sitemap = read('sitemap.xml');
  return {
    read, has: (f) => fs.existsSync(path.join(dist, f)),
    urls: [...sitemap.matchAll(/<loc>https:\/\/supgaja\.com(\/rank\/[^<]*)<\/loc>/g)].map((m) => m[1]),
    llms: read('llms.txt'),
    linked: ['insights/index.html', 'vacancy/gangwon/index.html'].map(read),
  };
}

test('빌드: 페이지·sitemap·llms·내부 링크가 생기고 새 주소는 30개 이하', (t) => {
  const b = realBuild(t, { enabled: true, naverRating: true });
  assert.ok(b.urls.length > 3 && b.urls.length <= 30, `${b.urls.length}개`);
  for (const u of b.urls) assert.ok(b.has(`${u.slice(1)}index.html`), u);
  assert.match(b.read('rank/weekend/index.html'), /<link rel="canonical" href="https:\/\/supgaja\.com\/rank\/weekend\/"/);
  assert.match(b.llms, /\]\(https:\/\/supgaja\.com\/rank\/\)/);
  const [insights, vacancy] = b.linked;
  assert.ok(insights.indexOf('href="/rank/weekend/"') > insights.indexOf('마감률이 높은 휴양림 10곳'));
  assert.ok(insights.indexOf('href="/rank/weekend/"') < insights.indexOf('<h2>수집 이력</h2>'));
  assert.match(vacancy, /href="\/rank\/weekend\/gangwon\/"/);
  assert.doesNotMatch(b.read('vacancy/gangwon/this-weekend/index.html').replace(/<header class="top">[\s\S]*?<\/header>/, ''), /\/rank\//); // 공통 머리글의 메뉴(이슈 #93)는 빼고 본문의 링크만 본다
});

test('빌드: enabled 가 false 면 /rank/ 가 어디에도 없다', (t) => {
  const b = realBuild(t, { enabled: false, naverRating: true });
  assert.ok(!b.has('rank'));
  assert.deepEqual(b.urls, []);
  for (const text of [b.llms, ...b.linked]) assert.doesNotMatch(text, /\/rank\//);
});

test('빌드: naverRating 이 false 면 별점 페이지·sitemap 줄·링크만 없다', (t) => {
  const b = realBuild(t, { enabled: true, naverRating: false });
  assert.ok(b.has('rank/weekend/index.html') && !b.has('rank/rating'));
  assert.ok(!b.urls.includes('/rank/rating/'));
  for (const u of b.urls) assert.doesNotMatch(b.read(`${u.slice(1)}index.html`), /\/rank\/rating\/|별점/, u);
});
