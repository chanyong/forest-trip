// 이슈 #101: 예약률은 숙소와 야영장을 섞지 않는다, 지난 달력 줄은 여는 날 기준으로 숨긴다, 지도 곳 수·휴대폰 그리드 이름.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rateOf } from '../src/lib/rate.mjs';
import { buildReservationGuide } from './reservation.mjs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
// 금원산(ID02030077) 2027-01-01T18:09Z 수집본의 값
const both = { booking: { '01': { we: [219, 307], wd: [140, 593] }, '02': { we: [0, 1040], wd: [0, 1920] } } };

test('숙소가 있으면 숙소만: 야영장과 섞은 16%가 아니라 71%', () => {
  assert.deepEqual(rateOf(both), { we: 71, wd: 24, kind: '01' });
  assert.deepEqual(rateOf(both, ['01', '02']), { we: 71, wd: 24, kind: '01' });
});

test('야영장만 골랐거나 숙소가 없으면 야영장 값과 표시', () => {
  assert.deepEqual(rateOf(both, ['02']), { we: 0, wd: 0, kind: '02' });
  assert.deepEqual(rateOf({ booking: { '02': { we: [5, 10], wd: [1, 9] } } }), { we: 50, wd: null, kind: '02' });
  assert.deepEqual(rateOf({}), { we: null, wd: null, kind: null });
});

test('예약 일정 달력: 줄과 달 묶음에 날짜가 있어 여는 날보다 지난 것은 숨는다', () => {
  const status = JSON.parse(read('../public/data/status.json'));
  const page = buildReservationGuide({ status, esc: String, SITE: '', kstTime: '', forestUrl: () => '', todayISO: '2027-01-01', generatedAt: status.generatedAt });
  const rows = [...page.body.matchAll(/<tr data-d="([\d-]+)">/g)].map((m) => m[1]);
  assert.deepEqual(rows, page.cal.map((r) => r.date));
  const months = [...page.body.matchAll(/<div data-d="([\d-]+)"><table class="cal">/g)].map((m) => m[1]);
  assert.deepEqual(months, [...new Map(rows.map((d) => [d.slice(0, 7), d])).values()]);
  const script = read('./build-static.mjs').match(/const HIDE_PAST_JS = `<script>(.*)<\/script>`;/)[1];
  const els = ['2027-01-01', '2027-01-02', '2027-01-03'].map((d) => ({ d, hidden: false, getAttribute: () => d }));
  new Function('document', 'Date', script)({ querySelectorAll: () => els }, class extends Date { static now() { return Date.parse('2027-01-01T15:00:00Z'); } });
  assert.deepEqual(els.map((e) => e.hidden), [true, false, false]);
});

test('지도 머리 숫자는 빈자리 있는 곳, 휴대폰 그리드 휴양림 이름은 줄 전체 폭', () => {
  assert.match(read('../src/components/MapView.tsx'), /지도 영역 안 <b>\{inView\.length - inViewEmpty\}<\/b>곳/);
  assert.match(read('../src/components/GridView.tsx'), /NARROW && <div className="gtitle">/);
  assert.match(read('../src/index.css'), /\.gtitle \{ grid-column: 1 \/ -1;/);
});
