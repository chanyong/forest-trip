// 이슈 #103 첫 PR: 객실별 길이, 곳 수 기준 시각, 객실 없는 곳, 없는 휴양림 주소, 만드는 쪽 메모
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATE_PREVIEW, ROOM_PREVIEW, previewRooms } from '../src/lib/rooms.mjs';
import { miscountNote, stampOf } from './stats-pages.mjs';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(WEB, f), 'utf8');

test('객실별은 가까운 날짜의 객실 몇 개만 먼저 보이고 나머지 수를 알려 준다', () => {
  const goods = Array.from({ length: 107 }, (_, i) => ({ id: i, hits: i === 100 ? [0, 1, 2] : i === 50 ? [0] : [3 + i] }));
  const { shown, more } = previewRooms(goods);
  assert.equal(shown.length, ROOM_PREVIEW);
  assert.equal(more, 107 - ROOM_PREVIEW);
  assert.deepEqual(shown.slice(0, 2).map((g) => g.id), [100, 50]);
  assert.equal(goods[0].id, 0, '원본 순서는 바꾸지 않는다');
  assert.ok(ROOM_PREVIEW <= 6 && DATE_PREVIEW <= 6);
  assert.equal(previewRooms([{ hits: [1] }]).more, 0);
  const camp = { goods: { kind: '02' }, hits: [0, 1, 2] }, room = { goods: { kind: '01' }, hits: [0] };
  assert.equal(previewRooms([camp, room]).shown[0], room, '같은 날짜면 숙소가 먼저');
});

test('새로 빈 객실은 미리보기에서 빠지지 않는다', () => {
  const old = Array.from({ length: 8 }, (_, i) => ({ id: i, goods: { kind: '01' }, hits: [0, 1] }));
  const later = { id: 'new-later', goods: { kind: '02' }, hits: [9], fresh: true };
  const near = { id: 'new-near', goods: { kind: '02' }, hits: [2], fresh: true };
  const { shown } = previewRooms([...old, later, near]);
  assert.deepEqual(shown.slice(0, 3).map((g) => g.id), ['new-near', 'new-later', 0]);
});

test('0건이 된 휴양림에는 펼친 빈 줄을 남기지 않고, 더 보기는 객실 표 자리로 연다', () => {
  const t = read('src/components/TableView.tsx');
  assert.match(t, /isOpen && r\.total > 0 \? previewRooms/);
  assert.match(t, /onOpen\(f\.id, r\.goods\.every/);
  assert.match(read('src/components/ForestDrawer.tsx'), /toRooms\) panel\.current\?\.querySelector\(toRooms === '02'/);
});

test('객실별 목록은 좁은 날짜 칸이 아니라 휴양림 줄 아래 전체 폭에 둔다', () => {
  const t = read('src/components/TableView.tsx');
  assert.match(t, /<tr className="rooms-row"[\s\S]*?<td colSpan=\{7\}>/);
  assert.match(t, /previewRooms\(r\.goods\)/);
  assert.match(read('src/index.css'), /\.ftable tr\.rooms-row > td \{ display: block; \}/);
});

test('곳 수 곁의 기준 시각은 한국 시간', () => {
  assert.equal(stampOf({ generatedAt: '2027-01-01T10:04:01Z' }), '1/1 19:04 기준');
  assert.match(read('scripts/build-static.mjs'), /<b>\$\{list\.length\}곳<\/b>\(\$\{kstTime\} 기준\)/);
});

test('객실이 없는 휴양림은 까닭을 적고, 없는 휴양림 주소는 안내한다', () => {
  assert.match(read('src/components/ForestDrawer.tsx'), /객실 정보를 가져오지 못했어요/);
  assert.match(read('src/App.tsx'), /forestId && !forest[\s\S]{0,80}찾는 휴양림이 없어요/);
});

test('방문자 화면에 만드는 쪽 메모를 두지 않는다', () => {
  const note = miscountNote([['이 주 자료', { week: '2026-W53', generatedAt: '2026-12-27T17:14:59.283Z' }]]);
  assert.match(note, /^<details class="note miscount"><summary><b>예약률이 실제보다 높게/);
  assert.doesNotMatch(note, /원래 값|다시 계산/);
  assert.doesNotMatch(read('scripts/insights.mjs').split('return `').join(''), /\(초판\)|빌드 때마다 새로 계산합니다/);
});

test('둘째 PR: 조건 제목·야영장 안내·바닥글 메뉴', async () => {
  const { condTitle } = await import('../src/lib/quick.mjs');
  const base = { sidos: [], types: [], kinds: [], from: '2027-01-02', to: '2027-02-28', nights: 1, weekend: false, wait: false, mine: false, people: 0, pmax: 0, q: '', flags: [], wdRate: '', weRate: '' };
  assert.equal(condTitle(base, base, []), '');
  assert.equal(condTitle({ ...base, sidos: ['1'], from: '2027-01-02', to: '2027-01-02', people: 4 }, base, ['서울/인천/경기']), '서울/인천/경기 · 1.2 · 4인 이상');
  assert.equal(condTitle({ ...base, wait: true }, base, []), '조건 1개');
  const navOf = (f) => /<nav[^>]*aria-label="사이트 링크">([\s\S]*?)<\/nav>/.exec(read(f))[1]
    .match(/href="[^"]+">[^<]+/g);
  const home = navOf('src/App.tsx');
  assert.equal(home.length, 9);
  for (const f of ['public/about.html', 'public/faq.html', 'public/privacy.html', 'public/terms.html', 'scripts/build-static.mjs']) assert.deepEqual(navOf(f), home, f);
});

test('둘째 PR: 의견 칸 자리, 대체 글꼴, 별점 기준, 그리드 머리 이름', () => {
  for (const f of ['public/about.html', 'public/privacy.html', 'public/terms.html']) assert.match(read(f), /class="fb-slot"[^>]*><\/div>\s*<footer>/, f);
  for (const f of ['src/index.css', 'scripts/site-shell.mjs']) assert.match(read(f), /font-family: 'Pretendard Fallback'; src: local\('Malgun Gothic'\)/, f);
  assert.match(read('src/components/Reviews.tsx'), /n\.v >= MIN_REVIEWS \? n\.s : null/);
  assert.match(read('src/components/GridView.tsx'), /topName \|\| '휴양림 \/ 객실'/);
});

test('야영장 안내는 받는 칸이 10개 이상이고 예약이 하나도 없을 때만, 본 기간과 함께', async () => {
  const { campNote } = await import('../src/lib/rooms.mjs');
  const camp = (str) => ({ goods: [{ kind: '02', s: str }] });
  assert.match(campNote(camp('.' + 'A'.repeat(12)), '2027-01-01'), /^1\/2~1\/13 야영장에 예약된 자리가 하나도 없어요/);
  assert.equal(campNote(camp('A'), '2027-01-01'), null, '받는 칸 1개는 근거가 못 된다');
  assert.equal(campNote(camp('A'.repeat(20) + 'F'), '2027-01-01'), null);
  assert.equal(campNote(camp('A'.repeat(20) + '1'), '2027-01-01'), null);
  assert.equal(campNote({ goods: [{ kind: '01', s: 'A'.repeat(20) }] }, '2027-01-01'), null);
});
