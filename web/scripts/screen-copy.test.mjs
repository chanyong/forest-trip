// 이슈 #79: 폰 가로 표 넘침, 달력 다크 대비, 정적 페이지 겹치는 버튼, '뺀 곳' 수, '이번 주말 예약가능' 산식 문구
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { heatAlpha } from '../src/lib/heat.mjs';
import { homepageUrl } from '../src/lib/reserve.mjs';
import { homepageButton } from './forest-actions.mjs';
import { statsNotice, weekendLeftOut } from './stats-pages.mjs';
import { buildStatsTable } from './stats-table.mjs';
import { pageHScroll } from '../../qa/overflow.mjs';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(WEB, f), 'utf8');
const textOf = (h) => h.replace(/<style>[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

test('품질 점검의 가로 넘침은 innerWidth 가 아니라 clientWidth 와 견준다', () => {
  // 휴대폰 흉내에서는 넘친 만큼 innerWidth 도 늘어난다(852×393 에서 1058px 표)
  const doc = { documentElement: { scrollWidth: 1090, clientWidth: 852 } };
  assert.equal(pageHScroll(doc), 238);
  assert.match(read('../qa/qc.mjs'), /pageHScroll/);
  assert.doesNotMatch(read('../qa/qc.mjs'), /innerWidth/);
});

test('목록 표는 감싼 영역 안에서만 가로로 넘긴다', () => {
  assert.match(read('src/components/TableView.tsx'), /<div className="ftable-wrap">\s*<table className="ftable">/);
  assert.match(read('src/index.css'), /\.ftable-wrap\s*\{[^}]*overflow-x:\s*auto/);
  // position 이 없으면 표 안의 절대 위치 글(.sr-only)이 영역 밖으로 새어 페이지를 넓힌다
  assert.match(read('src/index.css'), /\.ftable-wrap\s*\{[^}]*position:\s*relative/);
});

test('높이가 낮은 화면(폰 가로)에서는 검색 조건을 위에 고정하지 않는다', () => {
  assert.match(read('src/index.css'), /@media \(max-height: 500px\) \{\s*\.filters \{ position: static;/);
});

// ---- 달력 대비 (WCAG 2.x 상대 휘도) ----
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = (c) => {
  const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const vars = (block) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));

test('달력에서 가장 진한 칸의 글자색은 라이트·다크 모두 4.5:1 이상', () => {
  const css = read('src/index.css');
  const light = vars(css.match(/^:root \{[\s\S]*?\n\}/m)[0]);
  const dark = vars(css.match(/^:root\[data-theme='dark'\] \{[\s\S]*?\n\}/m)[0]);
  const small = css.match(/\.cal-day \.cv small \{[^}]*color: var\(--([\w-]+)\)/)[1];
  const max = heatAlpha(7, 7);
  for (const [name, t] of [['light', light], ['dark', dark]]) {
    const open = rgb(t.open), surface = rgb(t.surface);
    const bg = open.map((v, i) => Math.round(v * max + surface[i] * (1 - max)));
    for (const k of ['sun', 'sat', 'ink', small]) {
      const got = contrast(rgb(t[k]), bg);
      assert.ok(got >= 4.5, `${name} --${k} ${got.toFixed(2)}`);
    }
  }
  assert.equal(heatAlpha(0, 7), 0.06);
  assert.match(read('src/components/CalendarView.tsx'), /heatAlpha\(v\.forests, maxForests\)/);
});

// ---- '뺀 곳' = 전체 − 집계 ----
const kinds = (we) => ({ '01': { we: [1, we], wd: [1, 400], open: [2, 0], price: null } });
const forest = (n, k) => ({ id: `F${n}`, name: `시험${n}휴양림`, type: '국립', sido: '2', sidoName: '강원', sigungu: '춘천시', fresh: 0, naver: null, kinds: k });
const snap = (extra = {}) => ({
  week: '2026-W52', monday: '2026-12-21', generatedAt: '2026-12-24T22:07:00.000Z', start: '2026-12-25', days: 60,
  weekends: { this: ['2026-12-25', '2026-12-26'], next: [] }, changes: { total: 0, since: null },
  forests: [forest(1, kinds(200)), forest(2, kinds(99)), forest(3, kinds(0)), forest(4, { '02': kinds(200)['01'] }), forest(5, {})], ...extra,
});
const ctx = { site: 'https://supgaja.com', regions: [{ code: '2', slug: 'gangwon', name: '강원' }], hasPage: () => true, alertAttr: () => '', rating: false };

test('뺀 곳은 전체에서 집계한 곳을 뺀 수이고 내역의 합과 같다', () => {
  assert.deepEqual(weekendLeftOut(snap()), { total: 4, short: 2, noData: 2 });
  assert.deepEqual(weekendLeftOut(snap(), '1'), { total: 0, short: 0, noData: 0 });
  const line = '숙소 주말 예약률에서 뺀 곳: 휴양림 4곳(주말 받는 칸 100개 미만 2곳, 숙소 예약 자료 없음 2곳).';
  assert.ok(textOf(statsNotice({ asOf: 'x', leftOut: weekendLeftOut(snap()) })).includes(line));
  assert.ok(textOf(buildStatsTable(snap(), [], ctx).body).includes(line));
});

test("'이번 주말 예약가능' 산식과 기준 시각을 표 아래에 적는다", () => {
  const note = textOf(buildStatsTable(snap(), [], ctx).body.match(/<p class="note stats-open-note">[\s\S]*?<\/p>/)[0]);
  assert.match(note, /비율이 아니라 건수/);
  assert.match(note, /12\/25·12\/26 체크인 1박/);
  assert.match(note, /2026년 12월 25일 07:07\(KST\)에 수집한 자료/);
  assert.match(note, /주간 리포트/);
  const none = textOf(buildStatsTable(snap({ weekends: { this: [], next: [] } }), [], ctx).body);
  assert.doesNotMatch(none, /비율이 아니라 건수/);
});

test('홈페이지 버튼: 예약 버튼과 같은 곳이면 없고, 다른 곳이면 있다', () => {
  const esc = (v) => v;
  assert.equal(homepageButton('http://www.foresttrip.go.kr/0101', esc), '');
  assert.equal(homepageButton(undefined, esc), '');
  assert.match(homepageButton('https://forest.example.go.kr/', esc), /href="https:\/\/forest\.example\.go\.kr\/"[^>]*>휴양림 홈페이지/);
});

test('빌드: 정적 휴양림 페이지는 예약 버튼과 같은 곳을 여는 홈페이지 버튼을 내지 않는다', (t) => {
  const d = fs.mkdtempSync(path.join(tmpdir(), 'screen-copy-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  fs.writeFileSync(path.join(d, 'index.html'), '<!--HOME_STATIC-->');
  fs.writeFileSync(path.join(d, 'faq.html'), '<!--FAQ_JSONLD-->');
  fs.writeFileSync(path.join(d, 'about.html'), '{{FOREST_COUNT}}');
  execFileSync(process.execPath, [path.join(WEB, 'scripts/build-static.mjs')], { env: { ...process.env, SUPGAJA_DIST: d }, stdio: 'pipe' });
  const { forests } = JSON.parse(read('public/data/status.json'));
  let checked = 0;
  for (const f of forests) {
    const file = path.join(d, 'forest', f.id, 'index.html');
    if (!fs.existsSync(file)) continue;
    const actions = fs.readFileSync(file, 'utf8').match(/<div class="actions">[\s\S]*?<\/div>/)[0];
    assert.equal([...actions.matchAll(/<a [^>]*href="http[^"]*"/g)].length, homepageUrl(f.url) ? 2 : 1, `${f.name} ${f.url}`);
    checked++;
  }
  assert.ok(checked > 100, `${checked}`);
});

test('손으로 쓴 페이지에는 공통 머리글·모양이 들어갈 자리가 있다(이슈 #93)', () => {
  for (const f of ['about', 'faq', 'privacy', 'terms', '404']) {
    const h = fs.readFileSync(path.join(WEB, `public/${f}.html`), 'utf8');
    for (const mark of ['<!--SITE_HEAD-->', '<!--SITE_HEADER-->']) assert.equal(h.split(mark).length, 2, `${f}.html ${mark}`);
  }
});
