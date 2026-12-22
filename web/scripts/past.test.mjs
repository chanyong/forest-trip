// 이슈 #58: 지난 날짜 숨기기(한국 시간), 홈 카드 → 상세 페이지, 사이트맵, 메뉴.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { todayKST, trimPast } from '../src/lib/past.mjs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const status = { generatedAt: '2026-12-21T13:47:00Z', start: '20261221', days: 4, forests: [{ id: '1', goods: [{ id: 'g', s: 'AFCR' }] }] };

test('오늘은 한국 시간 기준', () => {
  assert.equal(todayKST(Date.parse('2026-12-21T14:59:59Z')), '2026-12-21');
  assert.equal(todayKST(Date.parse('2026-12-21T15:00:00Z')), '2026-12-22');
});

test('어제 수집본은 오늘부터 남는다', () => {
  const t = trimPast(status, '2026-12-22');
  assert.equal(t.start, '20261222');
  assert.equal(t.days, 3);
  assert.equal(t.forests[0].goods[0].s, 'FCR');
  assert.equal(status.forests[0].goods[0].s, 'AFCR', '원본은 그대로');
});

test('오늘 수집본은 그대로, 범위가 모두 지났으면 0일', () => {
  assert.equal(trimPast(status, '2026-12-21'), status);
  assert.equal(trimPast(status, '2027-01-01').days, 0);
});

test('앱(첫 로드·새 수집본)과 정적 생성이 모두 지난 날짜를 뺀다', () => {
  const app = read('../src/App.tsx');
  assert.match(app, /const s = trimPast\(raw\)/);
  assert.match(app, /const ns = trimPast\(n\.status\)/);
  assert.match(read('./build-static.mjs'), /= trimPast\(JSON\.parse/);
});

test('목록의 휴양림 이름은 상세 페이지 링크, 팝업은 빠른 보기 버튼', () => {
  const t = read('../src/components/TableView.tsx');
  assert.match(t, /<a className="fname" href=\{`\/forest\/\$\{encodeURIComponent\(f\.id\)\}`\}/);
  assert.match(t, /className="expand preview"/);
});

test('사이트맵에 보기 방식만 다른 주소가 없다', () => {
  for (const p of ['./build-static.mjs', '../public/sitemap.xml']) assert.doesNotMatch(read(p), /\?view=/, p);
});

test('머리글·바닥글 메뉴에 예약 달력 링크', () => {
  assert.equal(read('../src/App.tsx').match(/href="\/reservation\/"/g).length, 3); // 머리글(넓은 화면)·갱신 줄(좁은 화면)·바닥글
});
